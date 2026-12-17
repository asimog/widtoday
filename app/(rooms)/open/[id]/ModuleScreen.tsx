"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ProgramView } from "@/components/ProgramView";
import type { ModuleView } from "@/shared/programs";
import { appAction } from "@/app/shell/app-action";
import { useAsk } from "@/app/shell/AskProvider";
import { HistorySheet } from "@/app/shell/HistorySheet";
import { OfferSheet } from "@/app/shell/OfferSheet";
import { ShareSheet } from "@/app/shell/ShareSheet";
import { StorybookButton } from "@/app/shell/StorybookButton";
import styles from "@/app/shell/shell.module.css";

const SAVE_AFTER = 2500;

/** One thing someone made, by itself, with what they can do with it. */
export function ModuleScreen({ module, place, people }: { module: ModuleView; place: { state: Record<string, unknown>; version: number } | null; people: { id: string; name: string }[] }) {
  const router = useRouter();
  const { home, tools, refresh, ask, openAsk, working, typed, say } = useAsk();
  const [sharing, setSharing] = useState(false);
  const [offering, setOffering] = useState(false);
  const [history, setHistory] = useState(false);
  const onHome = home.modules.some((each) => each.id === module.id);
  const version = useRef(place?.version ?? 0);
  const waiting = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latest = useRef<Record<string, unknown> | null>(null);

  useEffect(() => {
    void appAction("note_use", { id: module.id });
    const save = () => {
      if (waiting.current) clearTimeout(waiting.current);
      waiting.current = null;
      if (!latest.current) return;
      const state = latest.current;
      latest.current = null;
      void appAction<{ version: number }>("save_place", { id: module.id, state, version: version.current }).then((done) => {
        if (done.ok) version.current = done.result.version;
      });
    };
    const hidden = () => document.visibilityState === "hidden" && save();
    document.addEventListener("visibilitychange", hidden);
    return () => {
      document.removeEventListener("visibilitychange", hidden);
      save();
    };
  }, [module.id]);

  const keepValues = (values: Record<string, unknown>) => {
    latest.current = values;
    typed.set(module.id, values);
    if (waiting.current) clearTimeout(waiting.current);
    waiting.current = setTimeout(() => {
      const state = latest.current;
      latest.current = null;
      if (state) {
        void appAction<{ version: number }>("save_place", { id: module.id, state, version: version.current }).then((done) => {
          if (done.ok) version.current = done.result.version;
        });
      }
    }, SAVE_AFTER);
  };

  const addToHome = async () => {
    const response = await fetch("/api/home", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ module: module.id, requestKey: crypto.randomUUID() }) }).catch(() => null);
    if (!response?.ok) return say("That couldn't be added. Try again?");
    router.push("/");
    router.refresh();
  };

  return (
    <main className={styles.home}>
      <article className={styles.card} data-alone>
        <ProgramView
          key={`${module.id}:${module.version}`}
          source={module.source} library={module.library} currency={home.person.currency} tools={tools} refresh={refresh} looks={home.looks}
          values={typed.get(module.id) ?? place?.state} onValues={keepValues}
          onAsk={(words) => ask({ request: words, ...(module.library === "discover" ? { card: "discover" as const } : {}) })} onOpenModule={(id) => router.push(`/open/${id}`)}
        />
      </article>
      <div className={styles.buttons}>
        {!onHome && (
          <button type="button" className="wt-button" onClick={() => void addToHome()}>
            Add to my home
          </button>
        )}
        {module.mayChange && home.mayMake && (
          <button type="button" className="wt-button" data-style="quiet" disabled={working} onClick={() => openAsk({ module })}>
            Change it
          </button>
        )}
        {module.mine && people.length > 0 && (
          <button type="button" className="wt-button" data-style="quiet" onClick={() => setOffering(true)}>
            Put it on someone&apos;s home
          </button>
        )}
        {module.mine && home.mayMake && (
          <button
            type="button" className="wt-button" data-style="quiet"
            onClick={() =>
              void appAction<{ id: string }>("make_app", { title: module.title.slice(0, 80), subject: module.title.slice(0, 200), modules: [module.id] }).then((done) => {
                if (!done.ok) return say(done.message);
                router.push(`/app/${done.result.id}`);
                router.refresh();
              })
            }
          >
            Make it an app
          </button>
        )}
        {module.mine && people.length > 0 && (
          <button type="button" className="wt-button" data-style="quiet" onClick={() => setSharing(true)}>
            Share it
          </button>
        )}
        <StorybookButton id={module.id} />
        {module.library === "make" && (
          <button type="button" className="wt-button" data-style="quiet" onClick={() => print()}>
            Print it
          </button>
        )}
        {module.mayChange && module.version > 1 && (
          <button type="button" className="wt-button" data-style="quiet" onClick={() => setHistory(true)}>
            Earlier versions
          </button>
        )}
        {module.mine && (
          <button
            type="button" className="wt-button" data-style="quiet"
            onClick={() =>
              void appAction("put_away", { id: module.id }).then((done) => {
                say(done.ok ? "It's put away. You can bring it back from More." : done.message);
                if (done.ok) router.push(module.library === "module" ? "/" : "/explore");
                router.refresh();
              })
            }
          >
            Put it away
          </button>
        )}
      </div>
      <HistorySheet id={module.id} now={module.version} opened={history} onClose={() => setHistory(false)} />
      {offering && <OfferSheet id={module.id} title={module.title} onClose={() => setOffering(false)} />}
      <ShareSheet id={module.id} title={module.title} people={people} opened={sharing} onClose={() => setSharing(false)} />
    </main>
  );
}
