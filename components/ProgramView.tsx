"use client";

import { useEffect, useRef, useState } from "react";
import { Renderer, useRendererQuery, type OpenUIError } from "@openuidev/react-lang";
import { moduleLibrary } from "./library";

export type Tools = Record<string, (input: Record<string, unknown>) => Promise<unknown>>;

type Props = {
  source: string;
  streaming?: boolean;
  currency: string;
  tools: Tools;
  /** Goes up when the records behind the screen may have changed elsewhere. */
  refresh?: number;
  /** What was typed and chosen when this screen was last shown. Read once, as it opens. */
  values?: Record<string, unknown>;
  onValues?: (values: Record<string, unknown>) => void;
  onAsk?: (request: string) => void;
  onOpenModule?: (id: string) => void;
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

/** Shows one saved program. It never fetches or saves by itself; the app gives it its tools. */
export function ProgramView({ source, streaming = false, currency, tools, refresh = 0, values, onValues, onAsk, onOpenModule }: Props) {
  const [startingValues] = useState(values);
  const [problem, setProblem] = useState<"load" | "show" | null>(null);

  const onError = (errors: OpenUIError[]) => {
    const real = errors.filter((error) => error.severity !== "warning");
    // A failed save is announced by the app, with the server's own words.
    if (real.some((error) => error.source === "query")) setProblem("load");
    else if (real.some((error) => error.source !== "mutation")) setProblem("show");
    else setProblem(null);
  };

  return (
    <>
      <Renderer
        library={moduleLibrary(currency)}
        response={source}
        isStreaming={streaming}
        toolProvider={tools}
        initialState={startingValues}
        onStateUpdate={onValues}
        onError={onError}
        onAction={(event) => {
          if (event.type === "continue_conversation") onAsk?.(event.humanFriendlyMessage);
          if (event.type === "OpenModule") onOpenModule?.(String(event.params.module));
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
      {problem === "show" && (
        <p className="wt-notice" role="alert">
          Part of this couldn&apos;t be shown. Your records are safe.
        </p>
      )}
    </>
  );
}
