"use client";

import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { X } from "lucide-react";
import { ProgramView, type Tools } from "@/components/ProgramView";
import { DrawnPicture } from "@/components/art/picture";
import { CARD_PICTURES } from "@/components/art/covers";
import { Doing, type Does } from "@/components/doing";
import { cardOf, cards, type Card, type CardId } from "@/shared/experiences";
import type { AskEvent, HomeView, ModuleView } from "@/shared/programs";
import { AppSheet } from "./AppSheet";
import { appAction } from "./app-action";
import { askWidToday, stopRequest, type AskBody } from "./ask";
import { useKeeping, useReached } from "./keep";
import { upload } from "./upload";
import { useTools } from "./use-tools";
import styles from "./shell.module.css";

type Opening = { module?: ModuleView; card?: CardId; chat?: AskBody["chat"]; app?: { id: string; title: string; subject: string }; newApp?: boolean;
  /** A story that is already there, and what should happen to it. */
  story?: { id: string; title: string; does: "change" | "choices" | "tell" };
  /** Words already in the box. */
  words?: string;
  /** Where to go afterwards, when what is changed has a page of its own. */
  back?: string;
};
type Ask = {
  home: HomeView;
  tools: Tools;
  /** Goes up when records may have changed elsewhere. */
  refresh: number;
  reload: () => void;
  openAsk: (opening?: Opening) => void;
  ask: (body: AskBody, after?: (event: AskEvent) => void) => void;
  working: boolean;
  /** False while the server can't be reached. What is shown then was saved earlier. */
  reached: boolean;
  /** What is typed and chosen on each screen, kept while moving between pages. */
  typed: Map<string, Record<string, unknown>>;
  /** Says something at the bottom of the screen, with one thing to do about it if there is one. */
  say: (message: string, then?: Then) => void;
};
type Then = { label: string; do: () => void };
const AskContext = createContext<Ask | null>(null);
export const useAsk = () => {
  const found = useContext(AskContext);
  if (!found) throw new Error("useAsk is for screens inside the shell.");
  return found;
};

const WAITING: Record<CardId, string> = {
  story: "Writing your story and drawing its pages…",
  guided: "Planning the whole adventure, so it can always be finished. This takes about half a minute…",
  discover: "Setting up something to try…",
  make: "Laying out the paper…",
  treasure: "Building it piece by piece…",
};
const STORY_WAITING = { change: "Changing the story…", choices: "Planning where each choice could lead. This takes about half a minute…", tell: "Writing down the way you went…" };
const STORY_ASKS = { change: "What should change in", choices: "Let someone choose what happens in", tell: "Tell your way through" };

const titleOf = (sheet: Opening, card: Card | null) =>
  sheet.story ? `${STORY_ASKS[sheet.story.does]} “${sheet.story.title}”${sheet.story.does === "change" ? "?" : ""}` : sheet.module ? `What should change in “${sheet.module.title}”?` : sheet.app ? `What should “${sheet.app.title}” have next?` : sheet.newApp ? "What should your app be about?" : (card?.ask ?? "What would you like?");

export function AskProvider({ home: first, keepCopies, children }: { home: HomeView; keepCopies: boolean; children: ReactNode }) {
  const router = useRouter();
  const path = usePathname();
  const [sheet, setSheet] = useState<Opening | null>(null);
  const [card, setCard] = useState<Card | null>(null);
  const [style, setStyle] = useState<string | null>(null);
  const [words, setWords] = useState("");
  const [working, setWorking] = useState<{ words: string; jobId: string | null; preview: string | null } | null>(null);
  const [problem, setProblem] = useState<{ message: string; details: string[]; again: AskBody | null } | null>(null);
  const [choice, setChoice] = useState<(Extract<AskEvent, { type: "choose" }> & { body: AskBody }) | null>(null);
  const [worried, setWorried] = useState<Extract<AskEvent, { type: "worried" }> | null>(null);
  const [notice, showNotice] = useState<{ words: string; then?: Then } | null>(null);
  const setNotice = useCallback((words: string | null, then?: Then) => showNotice(words ? { words, then } : null), []);
  const [refresh, setRefresh] = useState(0);
  const stopping = useRef(false);
  const [typed] = useState(() => new Map<string, Record<string, unknown>>());

  const reload = useCallback(() => setRefresh((count) => count + 1), []);
  const back = useCallback(() => {
    reload();
    router.refresh();
  }, [reload, router]);
  const reached = useReached(back);
  useKeeping(keepCopies, path, first.person.id, reached);
  const [toolNames] = useState(first.tools);
  const screenTools = useTools(toolNames, (message, outOfDate) => {
    setNotice(message);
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

  const openAsk = useCallback((opening: Opening = {}) => {
    // A story being turned into the other kind picks its look the way a new one does.
    const becomes = opening.story && { change: "", choices: "guided", tell: "story" }[opening.story.does];
    const chosen = cardOf(becomes ?? opening.card ?? "") ?? null;
    setCard(chosen);
    setStyle(chosen?.styles[0]?.id ?? null);
    setWords(opening.words ?? "");
    setSheet(opening);
  }, []);

  const ask = useCallback(
    (body: AskBody, after?: (event: AskEvent) => void, backTo?: string) => {
      setSheet(null);
      setProblem(null);
      setChoice(null);
      setWorried(null);
      stopping.current = false;
      const notes: string[] = [];
      setWorking({ words: body.story ? STORY_WAITING[body.story.does] : body.card ? WAITING[body.card] : body.newApp ? "Making your app, and the first thing in it…" : body.moduleId ? "Changing it…" : "Making it…", jobId: null, preview: null });
      void askWidToday(body, (event) => {
        if (event.type === "job") setWorking((now) => now && { ...now, jobId: event.id });
        if (event.type === "note") notes.push(event.message);
        if (event.type === "preview") setWorking((now) => now && { ...now, preview: event.source });
        if (event.type === "state" && event.state !== "working") {
          const said = { checking: "Checking it works…", repairing: "Putting something right…", retrying: "Trying once more…" }[event.state];
          setWorking((now) => now && { ...now, words: said });
        }
        const finished = !["job", "note", "preview", "state"].includes(event.type);
        if (!finished) return;
        setWorking(null);
        if (after) after(event);
        if (event.type === "choose") setChoice({ ...event, body });
        if (event.type === "worried") setWorried(event);
        if (event.type === "asked" || event.type === "shared") {
          setNotice(event.message);
          router.refresh();
        }
        if (event.type === "failed" && !stopping.current) setProblem({ message: event.message, details: [...notes, ...event.details], again: body });
        if (body.chat) return reload();
        if (event.type === "story") {
          router.push(`/story/${event.id}`);
          router.refresh();
        }
        if (event.type === "open") router.push(`/open/${event.moduleId}`);
        if (event.type === "app") {
          router.push(`/app/${event.id}`);
          router.refresh();
        }
        if (event.type === "saved") {
          router.push(backTo ?? `/open/${event.module.id}`);
          router.refresh();
        }
      });
    },
    [reload, router, setNotice],
  );

  const closeSheet = useCallback(() => setSheet(null), []);
  const closeAnswer = useCallback(() => {
    setProblem(null);
    setChoice(null);
    setWorried(null);
  }, []);
  const value = useMemo(() => ({ home: first, tools, refresh, reload, openAsk, ask, working: working !== null, reached, typed, say: setNotice }), [ask, first, openAsk, reached, refresh, reload, setNotice, tools, typed, working]);
  const mine = cards.filter((each) => first.cards.includes(each.id));

  const doing = useMemo<Does>(
    () => ({
      me: first.person.id,
      open: (kind, id) => router.push(kind === "story" ? `/story/${id}` : kind === "app" ? `/app/${id}` : `/open/${id}`),
      talkTo: (person) => router.push(`/family?with=${person}`),
      start: (card, idea) => openAsk({ card, words: idea }),
      keep: async (kind, file, seconds) => {
        const kept = await upload(kind, file, { seconds });
        if (kept.ok) return kept.id;
        setNotice(kept.message);
        return null;
      },
      say: setNotice,
    }),
    [first.person.id, openAsk, router, setNotice],
  );

  return (
    <AskContext value={value}>
      {!reached && (
        <p className={styles.saved_earlier} role="status">
          We can&apos;t reach your home right now. This was saved earlier, and nothing can be changed until we&apos;re back.
        </p>
      )}
      <Doing value={doing}>{children}</Doing>

      <AppSheet opened={sheet !== null} onClose={closeSheet}>
        {sheet && (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              const request = words.trim();
              if (!request && !sheet.story) return;
              if (sheet.story) ask({ request, style, story: { id: sheet.story.id, does: sheet.story.does } });
              else ask({ request, moduleId: sheet.module?.id, card: card?.id, style, chat: sheet.chat, appId: sheet.app?.id, newApp: sheet.newApp }, undefined, sheet.back);
            }}
          >
            <header>
              <h2 id="ask-title">{titleOf(sheet, card)}</h2>
              <button type="button" className={styles.round} aria-label="Close" onClick={() => setSheet(null)}>
                <X aria-hidden />
              </button>
            </header>
            {!sheet.module && !sheet.chat && !sheet.newApp && !sheet.story && mine.length > 0 && (
              <div className={styles.pick} role="radiogroup" aria-label="What kind">
                {mine.map((each) => (
                  <button
                    key={each.id}
                    type="button"
                    role="radio"
                    aria-checked={card?.id === each.id}
                    onClick={() => {
                      const next = card?.id === each.id ? null : each;
                      setCard(next);
                      setStyle(next?.styles[0]?.id ?? null);
                    }}
                  >
                    <DrawnPicture picture={CARD_PICTURES[each.id]} width={240} />
                    {each.name}
                  </button>
                ))}
              </div>
            )}
            {card && card.styles.length > 1 && (
              <div className={styles.chips} role="radiogroup" aria-label="How it looks">
                {card.styles.map((each) => (
                  <button key={each.name} type="button" role="radio" aria-checked={style === each.id} onClick={() => setStyle(each.id)}>
                    {each.name}
                  </button>
                ))}
              </div>
            )}
            <textarea
              aria-labelledby="ask-title"
              rows={3}
              required={!sheet.story || sheet.story.does === "change"}
              value={words}
              placeholder={sheet.story ? (sheet.story.does === "change" ? "Such as: add a friendly dragon" : "Anything to keep in mind? You can leave this empty") : card ? `Such as: ${card.example}` : sheet.newApp ? "Such as: only molecules" : sheet.app ? `Something about ${sheet.app.subject}` : sheet.chat ? "Such as: plan Sunday lunch" : "Such as: a grocery list we can all add to"}
              onChange={(event) => setWords(event.target.value)}
            />
            <button type="submit" className="wt-button" disabled={!words.trim() && (!sheet.story || sheet.story.does === "change")}>
              {sheet.module || sheet.story?.does === "change" ? "Change it" : "Make it"}
            </button>
          </form>
        )}
      </AppSheet>

      {working && (
        <section className={styles.making} aria-live="polite" role="status">
          <div>
            <p className={styles.pulse}>{working.words}</p>
            {working.preview && (
              <div className={styles.card} inert>
                <ProgramView source={working.preview} streaming currency={first.person.currency} tools={tools} />
              </div>
            )}
            {working.jobId && (
              <button
                type="button"
                className="wt-button"
                data-style="quiet"
                onClick={() => {
                  stopping.current = true;
                  void stopRequest(working.jobId!).then((message) => message && setNotice(message));
                }}
              >
                Stop
              </button>
            )}
          </div>
        </section>
      )}

      <AppSheet opened={Boolean(problem || choice || worried)} onClose={closeAnswer}>
        {problem && (
          <div role="alert">
            <h2>{problem.message}</h2>
            {problem.details.length > 0 && (
              <details>
                <summary>What went wrong</summary>
                <ul>
                  {problem.details.map((each, index) => (
                    <li key={index}>{each}</li>
                  ))}
                </ul>
              </details>
            )}
            <div className={styles.buttons}>
              <button type="button" className="wt-button" data-style="quiet" onClick={() => setProblem(null)}>
                Not now
              </button>
              {problem.again && (
                <button type="button" className="wt-button" onClick={() => ask(problem.again!)}>
                  Try again
                </button>
              )}
            </div>
          </div>
        )}
        {choice && (
          <div>
            <h2>{choice.message}</h2>
            <div className={styles.options}>
              {choice.options.map((option) => (
                <button
                  key={option.moduleId ?? "new"}
                  type="button"
                  className="wt-button"
                  data-style={option.moduleId ? "main" : "quiet"}
                  onClick={() => {
                    setChoice(null);
                    if (option.alone) ask({ ...choice.body, appId: undefined });
                    else if (!option.moduleId) ask({ ...choice.body, makeNew: true });
                    else if (option.open) router.push(`/open/${option.moduleId}`);
                    else ask({ ...choice.body, moduleId: option.moduleId });
                  }}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>
        )}
        {worried && (
          <div>
            <h2>{worried.message}</h2>
            <div className={styles.options}>
              {worried.people.map((person) => (
                <button key={person.id} type="button" className="wt-button" onClick={() => (setWorried(null), router.push(`/family?with=${person.id}`))}>
                  Message {person.name}
                </button>
              ))}
              <button type="button" className="wt-button" data-style="quiet" onClick={() => setWorried(null)}>
                Not now
              </button>
            </div>
          </div>
        )}
      </AppSheet>

      {notice && (
        <div className={styles.toast} role="alert">
          <span>{notice.words}</span>
          {notice.then && (
            <button type="button" className={styles.toast_do} onClick={() => (notice.then!.do(), setNotice(null))}>{notice.then.label}</button>
          )}
          <button type="button" className={styles.round} aria-label="OK" onClick={() => setNotice(null)}>
            <X aria-hidden />
          </button>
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
    <button
      type="button"
      className={styles.wrong}
      onClick={() => void appAction("report", { about: about ?? null }).then((done) => (done.ok ? setSent(true) : say(done.message)))}
    >
      Something feels wrong
    </button>
  );
}
