"use client";

import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { X } from "lucide-react";
import type { Tools } from "@/components/ProgramView";
import { Doing, type Does } from "@/components/doing";
import type { CardId } from "@/shared/experiences";
import type { HomeView, ModuleView } from "@/shared/programs";
import { appAction } from "./app-action";
import type { How, Sending } from "./chat/connect";
import { useKeeping, useReached } from "./keep";
import { upload } from "./upload";
import { useTools } from "./use-tools";
import styles from "./shell.module.css";

type Opening = {
  module?: ModuleView; card?: CardId; app?: { id: string }; newApp?: boolean;
  /** A story that is already there, and what should happen to it. */
  story?: { id: string; title: string; does: "change" | "choices" | "tell" };
  /** Words already in the box. */
  words?: string;
};
/** What is waiting in the box of the chat being opened. `send` sends it as it is. */
export type Draft = { words: string; how?: How; label?: string; send?: boolean };
type Ask = {
  home: HomeView;
  tools: Tools;
  /** Goes up when records may have changed elsewhere. */
  refresh: number;
  reload: () => void;
  /** Opens the right chat with something ready in its box. */
  openAsk: (opening?: Opening) => void;
  /** Asks WidToday now: in the chat that is open, or in a new one. */
  ask: (request: { request: string; how?: How }) => void;
  /** Says something in the chat that is open. The first words are what the person sees themselves say. */
  send: (label: string, sending?: Sending) => void;
  connect: (to: (label: string, sending: Sending) => void) => () => void;
  draft: Draft | null;
  setDraft: (draft: Draft | null) => void;
  /** False while the server can't be reached. What is shown then was saved earlier. */
  reached: boolean;
  /** What is typed and chosen on each screen, kept while moving between pages. */
  typed: Map<string, Record<string, unknown>>;
  /** Says something at the bottom of the screen, with one thing to do about it if there is one. */
  say: (message: string, then?: Then, brief?: boolean) => void;
};
type Then = { label: string; do: () => void };
const AskContext = createContext<Ask | null>(null);
export const useAsk = () => {
  const found = useContext(AskContext);
  if (!found) throw new Error("useAsk is for screens inside the shell.");
  return found;
};
/** Long enough to read it and press what it offers. */
const NOTICE_FOR = 9000;
const STORY_ASKS = { change: "Change this story", choices: "Let someone choose what happens", tell: "Tell your way through" };

export function AskProvider({ home: first, keepCopies, children }: { home: HomeView; keepCopies: boolean; children: ReactNode }) {
  const router = useRouter();
  const path = usePathname();
  const [notice, showNotice] = useState<{ words: string; then?: Then } | null>(null);
  const leaving = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  // Trouble stays until it is read. What went well goes away by itself.
  const say = useCallback((words: string, then?: Then, brief = false) => {
    clearTimeout(leaving.current);
    showNotice({ words, then });
    if (brief) leaving.current = setTimeout(() => showNotice(null), NOTICE_FOR);
  }, []);
  const [refresh, setRefresh] = useState(0);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [typed] = useState(() => new Map<string, Record<string, unknown>>());
  const chat = useRef<((label: string, sending: Sending) => void) | null>(null);
  const queued = useRef<{ label: string; sending: Sending } | null>(null);

  const reload = useCallback(() => setRefresh((count) => count + 1), []);
  const back = useCallback(() => {
    reload();
    router.refresh();
  }, [reload, router]);
  const reached = useReached(back);
  useKeeping(keepCopies, path, first.person.id, reached);
  const [toolNames] = useState(first.tools);
  const screenTools = useTools(toolNames, (message, outOfDate) => {
    say(message);
    if (outOfDate) reload();
  });
  const tools = useMemo<Tools>(
    () => ({
      ...screenTools,
      // Keeping a drawing is an upload, not a record, so it goes the way photos do.
      keep_drawing: async ({ png }) => {
        const kept = await upload("drawing", png as Blob);
        if (!kept.ok) throw new Error(kept.message);
        return kept;
      },
    }),
    [screenTools],
  );

  const connect = useCallback((to: (label: string, sending: Sending) => void) => {
    chat.current = to;
    if (queued.current) {
      const next = queued.current;
      queued.current = null;
      to(next.label, next.sending);
    }
    return () => void (chat.current = null);
  }, []);
  const send = useCallback((label: string, sending: Sending = {}) => {
    const next = { text: label, ...sending };
    if (chat.current) chat.current(label, next);
    else queued.current = { label, sending: next };
  }, []);

  const openAsk = useCallback(
    (opening: Opening = {}) => {
      const { module, app, story, card, newApp, words = "" } = opening;
      const about = module?.id ?? app?.id ?? story?.id;
      const becomes = story && ({ change: undefined, choices: "guided", tell: "story" } as const)[story.does];
      const how: How = { ...(card || becomes ? { card: card ?? becomes } : {}), ...(newApp ? { newApp } : {}), ...(story ? { story: { id: story.id, does: story.does } } : {}) };
      const label = story ? STORY_ASKS[story.does] : newApp ? "A whole app" : undefined;
      setDraft(words || Object.keys(how).length ? { words, label, how: Object.keys(how).length ? how : undefined } : null);
      if (!about) return router.push("/chat/new");
      void appAction<{ id: string }>("thread_about", { id: about }).then((done) => (done.ok ? router.push(`/chat/${done.result.id}`) : say(done.message)));
    },
    [router, say],
  );
  const ask = useCallback(
    ({ request, how }: { request: string; how?: How }) => {
      if (/^\/chat\/[^/]+/.test(path)) return send(request, { how, call: true });
      setDraft({ words: request, how, send: true });
      router.push("/chat/new");
    },
    [path, router, send],
  );

  const value = useMemo<Ask>(() => ({ home: first, tools, refresh, reload, openAsk, ask, send, connect, draft, setDraft, reached, typed, say }), [ask, connect, draft, first, openAsk, reached, refresh, reload, say, send, tools, typed]);
  const doing = useMemo<Does>(
    () => ({
      me: first.person.id,
      open: (_, id) => router.push(`/open/${id}`),
      talkTo: (person) => void appAction<{ id: string }>("thread_with", { person }).then((done) => (done.ok ? router.push(`/chat/${done.result.id}`) : say(done.message))),
      start: (card, idea) => openAsk({ card, words: idea }),
      keep: async (kind, file, seconds) => {
        const kept = await upload(kind, file, { seconds });
        if (kept.ok) return kept.id;
        say(kept.message);
        return null;
      },
      say,
    }),
    [first.person.id, openAsk, router, say],
  );

  return (
    <AskContext value={value}>
      {!reached && (
        <p className={styles.saved_earlier} role="status">
          We can&apos;t reach your home right now. This was saved earlier, and nothing can be changed until we&apos;re back.
        </p>
      )}
      <Doing value={doing}>{children}</Doing>
      {notice && (
        <div className={styles.toast} role="alert">
          <span>{notice.words}</span>
          {notice.then && <button type="button" className={styles.toast_do} onClick={() => (notice.then!.do(), showNotice(null))}>{notice.then.label}</button>}
          <button type="button" className={styles.round} aria-label="OK" onClick={() => showNotice(null)}><X aria-hidden /></button>
        </div>
      )}
    </AskContext>
  );
}

/** Tells the people who run the home that something felt wrong. It is on every screen. */
export function FeelsWrong({ about }: { about?: string }) {
  const { say } = useAsk();
  const [sent, setSent] = useState(false);
  if (sent) return <p className={styles.quiet}>Thank you for telling us. The grown-ups who run your home will see this.</p>;
  return (
    <button type="button" className={styles.wrong} onClick={() => void appAction("report", { about: about ?? null }).then((done) => (done.ok ? setSent(true) : say(done.message)))}>
      Something feels wrong
    </button>
  );
}
