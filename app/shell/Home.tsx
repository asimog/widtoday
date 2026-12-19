"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowUp, Sparkles } from "lucide-react";
import GridLayout, { useContainerWidth, type Layout } from "react-grid-layout";
import "react-grid-layout/css/styles.css";
import { Renderer } from "@openuidev/react-lang";
import { DrawnPicture } from "@/components/art/picture";
import { Backdrop } from "@/components/art/backdrop";
import { lookFrom } from "@/components/art/doodle/people";
import { PLACES, type PlaceName, type Time } from "@/components/art/doodle/places";
import { ProgramView } from "@/components/ProgramView";
import { ShowModule, ShowTitle } from "@/components/page/components";
import { library as pageLibrary } from "@/components/page-library";
import type { HomeView, ModuleView } from "@/shared/programs";
import type { DueItem } from "@/shared/reminders";
import { seeded } from "@/shared/seed";
import { appAction } from "./app-action";
import { Asks, Unused } from "./Asks";
import { useAsk } from "./AskProvider";
import { Due } from "./Due";
import { Beginning, WhoIsHere } from "./Beginning";
import styles from "./shell.module.css";

/** A picture at the top that suits the person. */
const TOPS: Record<string, { place: PlaceName; age: "child" | "adult" | "elder" }> = {
  child: { place: "space", age: "child" }, grandparent: { place: "garden", age: "elder" }, owner: { place: "living room", age: "adult" },
  owner_delegate: { place: "living room", age: "adult" }, adult: { place: "park", age: "adult" },
};

/** What does something by itself when it is pressed, so it doesn't also open the whole thing. */
const PRESSED = "button, a, input, select, textarea, label, audio, video, canvas, iframe, summary, [role=button], [role=slider], [role=tab], [contenteditable]";

function timeNow(time: string): Time {
  const hour = Number(time.slice(0, 2));
  return hour < 5 || hour >= 20 ? "night" : hour < 11 ? "morning" : hour < 17 ? "day" : "evening";
}

export function Home({ home, due }: { home: HomeView; due: { now: { time: string }; missed: DueItem[]; coming: DueItem[] } }) {
  const router = useRouter();
  const { tools, refresh, reload, ask, openAsk, reached, typed } = useAsk();
  const [movingVersion, setMovingVersion] = useState<number | null>(null);
  const moving = movingVersion === home.version;
  // Stays until everyone has been added, so nobody's home is built around half a family.
  const [describing, setDescribing] = useState(home.alone && !home.started);
  const used = useRef(new Set<string>());
  const top = TOPS[home.person.role] ?? TOPS.adult!;
  const time = timeNow(due.now.time);

  // Shared things are loaded again when the person comes back to the app.
  useEffect(() => {
    const returned = () => {
      if (document.visibilityState !== "visible") return;
      reload();
      router.refresh();
    };
    document.addEventListener("visibilitychange", returned);
    return () => document.removeEventListener("visibilitychange", returned);
  }, [reload, router]);

  const openModule = useCallback((id: string) => router.push(`/open/${id}`), [router]);
  const view = useCallback(
    (module: ModuleView) => (
      <article
        className={styles.card}
        data-opens
        id={`module-${module.id}`}
        // Anywhere that isn't something to press or type in opens it.
        onClick={(event) => {
          if ((event.target as HTMLElement).closest(PRESSED) || getSelection()?.toString()) return;
          openModule(module.id);
        }}
        // Pressing something in it is using it. Said once, so it isn't offered to be tidied away.
        onClickCapture={() => {
          if (used.current.has(module.id)) return;
          used.current.add(module.id);
          void appAction("note_use", { id: module.id });
        }}
      >
        {module.addedBy && <p className={styles.from}>New from {module.addedBy}</p>}
        <ProgramView
          source={module.source} library={module.library} currency={home.person.currency} tools={tools} refresh={refresh} looks={home.looks}
          values={typed.get(module.id)} onValues={(values) => void typed.set(module.id, values)}
          onAsk={(words) => ask({ request: words })} onOpenModule={openModule}
        />
        <button type="button" className={styles.opens} onClick={() => openModule(module.id)}>Open {module.title}</button>
      </article>
    ),
    [ask, home.looks, home.person.currency, openModule, refresh, tools, typed],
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
      <header className={styles.top}>
        <DrawnPicture
          className={styles.top_picture}
          width={1000}
          picture={{ style: "storybook", place: top.place, time, layer: "both", people: [{ look: home.looks[home.person.name.toLowerCase()] ?? lookFrom(home.person.name, seeded, top.age), at: 0.8, pose: "wave", feeling: "happy" }] }}
        />
        <h1>{home.person.name}&apos;s home</h1>
      </header>
      <Asks toAnswer={home.toAnswer} asked={home.asked} newDevices={home.newDevices} offers={home.offers} offered={home.offered} forStorybook={home.forStorybook} working={false} onMake={(request) => ask({ request })} />
      <Due missed={due.missed} coming={due.coming} />

      {!home.started && home.mayMake && (describing ? <WhoIsHere onDone={() => setDescribing(false)} /> : <Beginning />)}

      {/* Asking works while the home is still being built: nothing waits for it. */}
      {home.mayMake && (
        <div className={styles.ask_bar}>
          <button type="button" disabled={!reached} onClick={() => openAsk()}>Ask for anything<i aria-hidden><ArrowUp /></i></button>
          {home.tryAsking.map((words) => (
            <button key={words} type="button" className={styles.try} disabled={!reached} onClick={() => openAsk({ words })}><Sparkles aria-hidden /><span><small>Try asking</small>{words}</span></button>
          ))}
        </div>
      )}

      {home.apps.length > 0 && (
        <nav className={styles.apps} aria-label="Apps">
          {home.apps.map((app) => (
            <Link key={app.id} href={`/open/${app.id}`}>
              <span aria-hidden>{app.icon ?? "✨"}</span>
              {app.title}
            </Link>
          ))}
        </nav>
      )}

      {moving && home.id ? (
        <Arrange home={home} onSaved={() => router.refresh()} onCancel={() => setMovingVersion(null)} />
      ) : (
        <>
          <ShowModule value={showModule}>
            <ShowTitle value={false}>
              <Renderer library={pageLibrary} response={home.page} />
            </ShowTitle>
          </ShowModule>
          {home.unused && <Unused unused={home.unused} />}
          {home.modules.length > 1 && (
            <button type="button" className="wt-button" data-style="quiet" onClick={() => setMovingVersion(home.version)}>
              Move things around
            </button>
          )}
        </>
      )}
      {!home.modules.length && home.started && (
        <section className={`${styles.empty} wt-home-empty`}>
          <Backdrop kind="grain" tone="warm" className="wt-home-empty-backdrop" />
          <DrawnPicture
            className={styles.empty_room}
            width={720}
            picture={{ style: "storybook", place: seeded(home.id ?? home.person.name).pick(PLACES), time, layer: "both", people: [] }}
          />
          <p>Nothing here yet.{home.mayMake && " Ask for something, and it stays here for you."}</p>
          {home.mayMake && (
            <div className={styles.buttons}>
              <button type="button" className="wt-button" onClick={() => openAsk(home.cards.includes("story") ? { card: "story" } : {})}>
                {home.cards.includes("story") ? "Start with a story" : "Ask for something"}
              </button>
            </div>
          )}
        </section>
      )}
    </main>
  );
}

/** Moving modules by hand. Each is shown by its name only, so dragging is easy and nothing is pressed by mistake. */
function Arrange({ home, onSaved, onCancel }: { home: HomeView; onSaved: () => void; onCancel: () => void }) {
  const { say } = useAsk();
  const { width, containerRef, mounted } = useContainerWidth();
  const small = new Set([...home.page.matchAll(/Module\("([^"]+)", "small"\)/g)].map((found) => found[1]!));
  const order = [...home.page.matchAll(/Module\("([^"]+)"/g)].map((found) => found[1]!);
  const [layout, setLayout] = useState<Layout>(() => {
    let [x, y] = [0, 0];
    return order.map((id) => {
      const w = small.has(id) ? 1 : 2;
      if (x + w > 2) [x, y] = [0, y + 1];
      const at = { i: id, x, y, w, h: 1, maxH: 1 };
      x += w;
      return at;
    });
  });
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const putBack = async (before: { module: string; size: string }[]) => {
    const now = await appAction<{ version: number }>("home_version", {});
    const undone = now.ok ? await appAction("arrange", { id: home.id, modules: before }, { [home.id!]: now.result.version }) : now;
    if (undone.ok) router.refresh();
    else say(undone.message);
  };
  const reset = async () => {
    setBusy(true);
    const done = await appAction<{ before: { module: string; size: string }[] }>("reset_home", {});
    if (!done.ok) {
      setBusy(false);
      return say(done.message);
    }
    onSaved();
    say("Your page is back to how it began. Nothing was deleted.", { label: "Undo", do: () => void putBack(done.result.before) });
  };
  const save = async () => {
    setBusy(true);
    const modules = [...layout].sort((a, b) => a.y - b.y || a.x - b.x).map(({ i, w }) => ({ module: i, size: w === 1 ? "small" : "wide" }));
    const done = await appAction("arrange", { id: home.id, modules }, { [home.id!]: home.version });
    if (done.ok) onSaved();
    else {
      setBusy(false);
      say(done.message);
    }
  };
  return (
    <section className={styles.arrange} aria-label="Move things around">
      <p>Drag to move. Pull a corner to make something narrow or wide.</p>
      <div ref={containerRef}>
        {mounted && (
          <GridLayout width={width} layout={layout} gridConfig={{ cols: 2, rowHeight: 84, margin: [12, 12] }} onLayoutChange={setLayout}>
            {layout.map(({ i }) => {
              const found = home.modules.find((each) => each.id === i);
              return (
                <div key={i} className={styles.piece}>
                  <strong>{found?.title}</strong>
                  <button type="button" aria-label={`Take ${found?.title} off my home`} onPointerDown={(event) => event.stopPropagation()} onClick={() => setLayout((now) => now.filter((each) => each.i !== i))}>
                    Take off
                  </button>
                </div>
              );
            })}
          </GridLayout>
        )}
      </div>
      <div className={styles.buttons}>
        <button type="button" className="wt-button" data-style="quiet" disabled={busy} onClick={onCancel}>
          Leave it as it was
        </button>
        <button type="button" className="wt-button" disabled={busy} onClick={() => void save()}>
          Keep this
        </button>
      </div>
      {asking ? (
        <div className={styles.ask_card}>
          <p>This puts back what your page began with. What you added since comes off the page, and stays yours to open and add again.</p>
          <div className={styles.buttons}>
            <button type="button" className="wt-button" disabled={busy} onClick={() => void reset()}>Yes, reset my page</button>
            <button type="button" className="wt-button" data-style="quiet" disabled={busy} onClick={() => setAsking(false)}>Not now</button>
          </div>
        </div>
      ) : (
        <button type="button" className={styles.wrong} disabled={busy} onClick={() => setAsking(true)}>Reset my page</button>
      )}
    </section>
  );
}
