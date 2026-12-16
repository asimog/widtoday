"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Renderer } from "@openuidev/react-lang";
import { ProgramView } from "@/components/ProgramView";
import { ShowModule } from "@/components/page/components";
import { library as pageLibrary } from "@/components/page-library";
import type { AskEvent, HomeView, ModuleView } from "@/shared/programs";
import Link from "next/link";
import { askWidToday, stopRequest } from "./ask";
import { Asks } from "./Asks";
import { appAction } from "./app-action";
import { useTools } from "./use-tools";
import styles from "./shell.module.css";

type Draft = { source: string; saved: ModuleView | null };

export function Home({ home: first }: { home: HomeView }) {
  const router = useRouter();
  const [home, setHome] = useState(first);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [working, setWorking] = useState<{ moduleId?: string; words: string } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [details, setDetails] = useState<string[]>([]);
  const [choice, setChoice] = useState<Extract<AskEvent, { type: "choose" }> | null>(null);
  const [jobId, setJobId] = useState<string | null>(null);
  const [refresh, setRefresh] = useState(0);
  const [target, setTarget] = useState<ModuleView | null>(null);
  const [request, setRequest] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);

  // After an answer or a yes, the server sends this page's records again.
  const [seen, setSeen] = useState(first);
  if (seen !== first) {
    setSeen(first);
    setHome(first);
  }
  // A new screen moves from its preview onto the page. This keeps what was typed in it.
  const [typed] = useState(() => new Map<string, Record<string, unknown>>());
  const [toolNames] = useState(first.tools);
  const tools = useTools(toolNames, (message, outOfDate) => {
    setNotice(message);
    if (outOfDate) setRefresh((count) => count + 1);
  });

  // Shared things are loaded again when the person comes back to the app.
  useEffect(() => {
    const returned = () => {
      if (document.visibilityState === "visible") setRefresh((count) => count + 1);
    };
    document.addEventListener("visibilitychange", returned);
    return () => document.removeEventListener("visibilitychange", returned);
  }, []);

  const openModule = useCallback((id: string) => {
    const found = document.getElementById(`module-${id}`);
    if (found) found.scrollIntoView({ block: "start" });
    else {
      // It isn't on this home, so it is shown above it instead.
      void appAction<ModuleView>("module", { id }).then((found) =>
        found.ok ? setDraft({ source: found.result.source, saved: found.result }) : setNotice(found.message),
      );
    }
  }, []);

  const start = useCallback(async (words: string, module?: ModuleView, makeNew = false) => {
    setNotice(null);
    setDetails([]);
    setChoice(null);
    setJobId(null);
    setWorking({ moduleId: module?.id, words: module ? "Changing this…" : "Making it…" });
    if (!module) setDraft(null);
    await askWidToday({ request: words, moduleId: module?.id, makeNew }, (event) => {
      if (event.type === "job") setJobId(event.id);
      // Anything that went wrong on the way is shown, even when it was put right.
      if (event.type === "note") setDetails((now) => [...now, event.message]);
      if (event.type === "choose") setChoice(event);
      if (event.type === "shared") setNotice(event.message);
      if (event.type === "open") openModule(event.moduleId);
      if (event.type === "preview") setDraft({ source: event.source, saved: null });
      if (event.type === "state" && event.state !== "working") {
        const said = { checking: "Checking it works…", repairing: "Putting something right…", retrying: "Trying once more…" }[event.state];
        setWorking((now) => now && { ...now, words: said });
      }
      if (event.type === "failed" || event.type === "asked") {
        setNotice(event.message);
        if (event.type === "failed") setDetails(event.details);
        setDraft((now) => (now?.saved ? now : null));
      }
      if (event.type === "saved") {
        const { module: saved } = event;
        if (module) {
          const updated = (each: ModuleView) => (each.id === saved.id ? { ...saved, addedBy: each.addedBy } : each);
          setHome((now) => ({ ...now, modules: now.modules.map(updated) }));
          setDraft((now) => (now?.saved?.id === saved.id ? { source: saved.source, saved } : now));
        } else {
          setDraft({ source: saved.source, saved });
        }
      }
    });
    setWorking(null);
    setJobId(null);
    router.refresh();
  }, [openModule, router]);

  const openAsk = useCallback((module: ModuleView | null) => {
    setTarget(module);
    dialog.current?.showModal();
  }, []);

  const addToHome = async (module: ModuleView) => {
    const response = await fetch("/api/home", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ module: module.id, requestKey: crypto.randomUUID() }),
    }).catch(() => null);
    if (!response?.ok) {
      setDetails([response ? `WidToday answered with error ${response.status}.` : "WidToday couldn't be reached."]);
      return setNotice("That couldn't be added. Try again?");
    }
    setHome((await response.json()) as HomeView);
    setDraft(null);
  };

  const view = useCallback(
    (module: ModuleView) => (
      <article className={styles.card} id={`module-${module.id}`} aria-busy={working?.moduleId === module.id}>
        {module.addedBy && <p className={styles.from}>New from {module.addedBy}</p>}
        <ProgramView
          source={module.source}
          currency={first.person.currency}
          tools={tools}
          refresh={refresh}
          values={typed.get(module.id)}
          onValues={(values) => void typed.set(module.id, values)}
          onAsk={(words) => void start(words)}
          onOpenModule={openModule}
        />
        {module.mayChange && home.mayMake && (
          <button type="button" className={styles.change} disabled={Boolean(working)} onClick={() => openAsk(module)}>
            Change <span className={styles.hidden}>{module.title}</span>
          </button>
        )}
        {working?.moduleId === module.id && <p role="status">{working.words}</p>}
      </article>
    ),
    [first.person.currency, home.mayMake, openAsk, openModule, refresh, start, tools, typed, working],
  );

  const showModule = useMemo(() => {
    const byId = new Map(home.modules.map((module) => [module.id, module]));
    return (id: string) => {
      const found = byId.get(id);
      return found ? view(found) : null;
    };
  }, [home.modules, view]);

  return (
    <main className={styles.home}>
      <nav className={styles.top}>
        <Link href="/more">More</Link>
      </nav>
      <Asks
        toAnswer={home.toAnswer}
        asked={home.asked}
        newDevices={home.newDevices}
        working={Boolean(working)}
        onMake={(words) => void start(words)}
      />
      {(notice || details.length > 0) && (
        <div className="wt-notice" role="alert">
          <span>{notice ?? "Something went wrong on the way, and was put right."}</span>
          {details.length > 0 && (
            <details>
              <summary>What went wrong</summary>
              <ul>
                {details.map((each, index) => (
                  <li key={index}>{each}</li>
                ))}
              </ul>
            </details>
          )}
          <button
            type="button"
            className="wt-button"
            data-style="quiet"
            onClick={() => {
              setNotice(null);
              setDetails([]);
            }}
          >
            OK
          </button>
        </div>
      )}
      {choice && (
        <section className={styles.ask_card} aria-label={choice.message}>
          <p>
            <strong>{choice.message}</strong>
          </p>
          <div className={styles.buttons}>
            {choice.options.map((option) => (
              <button
                key={option.moduleId ?? "new"}
                type="button"
                className="wt-button"
                data-style={option.moduleId ? "main" : "quiet"}
                onClick={() => {
                  setChoice(null);
                  const chosen = home.modules.find((each) => each.id === option.moduleId);
                  if (!option.moduleId) void start(choice.request, undefined, true);
                  else if (option.open || !chosen) openModule(option.moduleId);
                  else void start(choice.request, chosen);
                }}
              >
                {option.label}
              </button>
            ))}
          </div>
        </section>
      )}
      {working && jobId && (
        <button type="button" className="wt-button" data-style="quiet" onClick={() => void stopRequest(jobId).then((problem) => problem && setNotice(problem))}>
          Stop
        </button>
      )}

      {(draft || (working && !working.moduleId)) && (
        <section className={styles.draft} aria-label="New">
          {working && !working.moduleId && <p role="status">{working.words}</p>}
          {draft?.saved ? (
            <>
              {view(draft.saved)}
              <button type="button" className="wt-button" onClick={() => void addToHome(draft.saved!)}>
                Add to my home
              </button>
            </>
          ) : (
            draft && (
              <article className={styles.card} inert>
                <ProgramView source={draft.source} streaming currency={first.person.currency} tools={tools} />
              </article>
            )
          )}
        </section>
      )}

      <ShowModule value={showModule}>
        <Renderer library={pageLibrary} response={home.page} />
      </ShowModule>
      {!home.modules.length && !draft && !working && (
        <p className={styles.empty}>
          Nothing here yet.{home.mayMake && " Ask for something, like a grocery list."}
        </p>
      )}

      {home.mayMake && (
        <button type="button" className={styles.ask} disabled={Boolean(working)} onClick={() => openAsk(null)}>
          Ask
        </button>
      )}

      <dialog ref={dialog} className={styles.sheet} aria-labelledby="ask-label">
        <form
          method="dialog"
          onSubmit={() => {
            const words = request.trim();
            if (!words) return;
            setRequest("");
            void start(words, target ?? undefined);
          }}
        >
          <label id="ask-label" htmlFor="ask-words">
            {target ? `What should change in “${target.title}”?` : "What would you like?"}
          </label>
          <textarea
            id="ask-words"
            rows={3}
            required
            value={request}
            onChange={(event) => setRequest(event.target.value)}
          />
          <div className={styles.buttons}>
            <button type="button" className="wt-button" data-style="quiet" onClick={() => dialog.current?.close()}>
              Not now
            </button>
            <button type="submit" className="wt-button">
              {target ? "Change it" : "Make it"}
            </button>
          </div>
        </form>
      </dialog>
    </main>
  );
}
