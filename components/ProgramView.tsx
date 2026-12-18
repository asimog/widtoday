"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Renderer, useRendererQuery, type OpenUIError } from "@openuidev/react-lang";
import type { LibraryId } from "@/shared/experiences";
import { isLife, type LifeId } from "@/shared/life";
import type { Look } from "@/shared/looks";
import { KnownLooks } from "./art/scene";
import { moduleLibrary } from "./library";
import { Unchecked } from "./kit";

export type Tools = Record<string, (input: Record<string, unknown>) => Promise<unknown>>;
type Library = ReturnType<typeof moduleLibrary>;

/** Each experience's components load only when something made with them is opened. */
const experiences: Record<Exclude<LibraryId, "module" | LifeId>, () => Promise<{ library: unknown }>> = {
  book: () => import("./experiences/book"),
  slides: () => import("./experiences/slides"),
  dream: () => import("./experiences/dream"),
  guided: () => import("./experiences/guided"),
  discover: () => import("./experiences/discover"),
  make: () => import("./experiences/make"),
  memory: () => import("./experiences/memory"),
  learn: () => import("./experiences/learn"),
};
const loaded = new Map<string, Library>();

function useLibrary(id: LibraryId, currency: string): Library | "failed" | null {
  // What a family-life screen writes as money depends on the currency, so each has its own.
  const key = isLife(id) ? `${id} ${currency}` : id;
  const [, arrived] = useState(0);
  const [failed, setFailed] = useState(false);
  const ready = id === "module" ? moduleLibrary(currency) : loaded.get(key);
  useEffect(() => {
    if (id === "module" || loaded.has(key)) return;
    let gone = false;
    const load = isLife(id) ? import("./life/libraries").then(({ lifeLibrary }) => ({ library: lifeLibrary(id, currency) as unknown })) : experiences[id]();
    load
      .then(({ library }) => {
        loaded.set(key, library as Library);
        if (!gone) arrived((count) => count + 1);
      })
      .catch(() => !gone && setFailed(true));
    return () => void (gone = true);
  }, [currency, id, key]);
  return ready ?? (failed ? "failed" : null);
}

type Props = {
  source: string;
  /** Which component library it was written for. */
  library?: LibraryId;
  streaming?: boolean;
  /** It is being changed, line by line, while it stays in use. */
  changing?: boolean;
  currency: string;
  tools: Tools;
  /** Goes up when the records behind the screen may have changed elsewhere. */
  refresh?: number;
  /** What was typed and chosen when this screen was last shown. Read once, as it opens. */
  values?: Record<string, unknown>;
  onValues?: (values: Record<string, unknown>) => void;
  onAsk?: (request: string) => void;
  onOpenModule?: (id: string) => void;
  /** One of the two choices in a story. */
  onChoose?: (pick: "first" | "second") => void;
  /** People the family has described, so they look the same everywhere. */
  looks?: Record<string, Look>;
  /** The renderer's own error codes, each kind once while this screen is open, so problems can be counted. */
  onProblems?: (codes: string[]) => void;
};

/** Loads every query again without rebuilding the screen. */
function Refresh({ when }: { when: number }) {
  const { retry } = useRendererQuery();
  const load = useRef(retry);
  useEffect(() => {
    load.current = retry;
  });
  useEffect(() => {
    if (when > 0) load.current();
  }, [when]);
  return null;
}

const noLooks: Record<string, Look> = {};

/** Gives an experience the few things it can't have by itself, such as real facts about a molecule. */
function Connected({ library, tools, children }: { library: LibraryId; tools: Tools; children: ReactNode }) {
  const [Provider, setProvider] = useState<null | ((props: { tools: Tools; children: ReactNode }) => ReactNode)>(null);
  const needs = library === "discover" || library === "make";
  useEffect(() => {
    if (!needs) return;
    let gone = false;
    void import("./experiences/connect").then(({ ConnectDiscover, ConnectMake }) => {
      if (!gone) setProvider(() => (library === "discover" ? ConnectDiscover : ConnectMake));
    });
    return () => void (gone = true);
  }, [library, needs]);
  if (!needs) return children;
  return Provider ? <Provider tools={tools}>{children}</Provider> : <p className="wt-waiting">Getting it ready…</p>;
}

/** Shows one saved program. It never fetches or saves by itself; the app gives it its tools. */
export function ProgramView({
  source, library: id = "module", streaming = false, changing = false, currency, tools, refresh = 0, values, onValues, onAsk, onOpenModule, onChoose, looks = noLooks, onProblems,
}: Props) {
  const reported = useRef(new Set<string>());
  const report = useRef(onProblems);
  useEffect(() => {
    report.current = onProblems;
  });
  const library = useLibrary(id, currency);
  const [startingValues] = useState(values);
  const [problem, setProblem] = useState<"load" | "show" | null>(null);

  const onError = useCallback((errors: OpenUIError[]) => {
    const real = errors.filter((error) => error.severity !== "warning");
    // A saved screen's problems are counted once a kind, not while it is still arriving.
    const fresh = streaming || changing ? [] : [...new Set(real.map((error) => error.code))].filter((code) => !reported.current.has(code));
    if (fresh.length) {
      fresh.forEach((code) => reported.current.add(code));
      report.current?.(fresh);
    }
    // A failed save is announced by the app, with the server's own words.
    if (real.some((error) => error.source === "query")) setProblem("load");
    else if (real.some((error) => error.source !== "mutation")) setProblem("show");
    else setProblem(null);
  }, [streaming, changing]);
  const known = useMemo(() => looks, [looks]);

  if (library === "failed") return <p className="wt-notice" role="alert">We couldn&apos;t load this. Check your connection and open it again.</p>;
  if (!library) return <p className="wt-waiting">Getting it ready…</p>;
  return (
    <KnownLooks value={known}>
      {/* While it arrives or changes it hasn't passed its checks, so nothing in it may act. */}
      <Unchecked value={streaming || changing}>
      <Connected library={id} tools={tools}>
        <Renderer
          library={library}
          response={source}
          isStreaming={streaming || changing}
          toolProvider={tools}
          initialState={startingValues}
          onStateUpdate={onValues}
          onError={onError}
          onAction={(event) => {
            const { type, params } = event as { type: string; params: Record<string, unknown> };
            if (type === "continue_conversation") onAsk?.(event.humanFriendlyMessage);
            if (type === "OpenModule") onOpenModule?.(String(params.module));
            if (type === "Choose") onChoose?.(params.pick as "first" | "second");
          }}
        >
          <Renderer.DefaultContent />
          <Refresh when={refresh} />
          {problem === "load" && (
            <div className="wt-notice" role="alert">
              <span>We couldn&apos;t load this.</span>
              <Renderer.Retry className="wt-button" data-style="quiet">
                Try again
              </Renderer.Retry>
            </div>
          )}
        </Renderer>
      </Connected>
      </Unchecked>
      {problem === "show" && !changing && (
        <p className="wt-notice" role="alert">
          Part of this couldn&apos;t be shown. Your records are safe.
        </p>
      )}
    </KnownLooks>
  );
}
