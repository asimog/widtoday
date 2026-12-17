"use client";

import { useCallback, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Renderer } from "@openuidev/react-lang";
import { DrawnPicture } from "@/components/art/picture";
import { PLACES } from "@/components/art/doodle/places";
import { ProgramView } from "@/components/ProgramView";
import { ShowModule, ShowTitle } from "@/components/page/components";
import { library as pageLibrary } from "@/components/page-library";
import { appAction } from "@/app/shell/app-action";
import { useAsk } from "@/app/shell/AskProvider";
import { ShareSheet } from "@/app/shell/ShareSheet";
import type { ModuleView } from "@/shared/programs";
import { seeded } from "@/shared/seed";
import styles from "@/app/shell/shell.module.css";

type Placed = { module: string; size: "small" | "wide" };
type AppView = {
  id: string; title: string; subject: string; icon: string | null; version: number; page: string;
  modules: ModuleView[]; stories: { id: string; title: string }[]; mine: boolean; mayChange: boolean;
};

/** A whole page about one subject. Its own box keeps to that subject. */
export function AppScreen({ app, people }: { app: AppView; people: { id: string; name: string }[] }) {
  const router = useRouter();
  const { home, tools, refresh, ask, openAsk, working, typed, say } = useAsk();
  const [words, setWords] = useState("");
  const [sharing, setSharing] = useState(false);
  const [tidying, setTidying] = useState(false);
  const order = useMemo<Placed[]>(() => [...app.page.matchAll(/Module\("([^"]+)", "(small|wide)"\)/g)].map(([, module, size]) => ({ module: module!, size: size as Placed["size"] })), [app.page]);

  const show = useCallback(
    (id: string) => {
      const story = app.stories.find((each) => each.id === id);
      if (story) {
        return (
          <article className={styles.card}>
            <Link className={styles.story_link} href={`/story/${id}`}>
              <DrawnPicture picture={{ style: "storybook", place: seeded(`cover ${id}`).pick(PLACES), time: "day", people: [], layer: "both" }} width={240} />
              {story.title}
            </Link>
          </article>
        );
      }
      const made = app.modules.find((each) => each.id === id);
      if (!made) return null;
      return (
        <article className={styles.card}>
          <ProgramView
            source={made.source} library={made.library} currency={home.person.currency} tools={tools} refresh={refresh} looks={home.looks}
            values={typed.get(id)} onValues={(values) => void typed.set(id, values)}
            onAsk={(request) => ask({ request, ...(app.mayChange ? { appId: app.id } : {}) })} onOpenModule={(other) => router.push(`/open/${other}`)}
          />
          <div className={styles.under}>
            <button type="button" onClick={() => router.push(`/open/${id}`)}>Open <span className={styles.hidden}>{made.title}</span></button>
            {made.mayChange && home.mayMake && (
              <button type="button" disabled={working} onClick={() => openAsk({ module: made })}>Change <span className={styles.hidden}>{made.title}</span></button>
            )}
          </div>
        </article>
      );
    },
    [app, ask, home.looks, home.mayMake, home.person.currency, openAsk, refresh, router, tools, typed, working],
  );

  const arrange = async (modules: Placed[]) => {
    const done = await appAction("arrange", { id: app.id, modules }, { [app.id]: app.version });
    if (!done.ok) say(done.message);
    router.refresh();
  };
  const nameOf = (id: string) => [...app.modules, ...app.stories].find((each) => each.id === id)?.title ?? "";

  return (
    <main className={styles.home}>
      <header className={styles.app_top}>
        <span className={styles.app_icon} aria-hidden>{app.icon ?? "✨"}</span>
        <h1>{app.title}</h1>
      </header>
      {app.mayChange && home.mayMake && (
        <form
          className={styles.app_ask}
          onSubmit={(event) => {
            event.preventDefault();
            if (!words.trim()) return;
            ask({ request: words.trim(), appId: app.id });
            setWords("");
          }}
        >
          <input aria-label={`Ask for something about ${app.subject}`} placeholder="Ask for more in this app" maxLength={1000} value={words} onChange={(event) => setWords(event.target.value)} />
          <button type="submit" className="wt-button" disabled={working || !words.trim()}>Add it</button>
        </form>
      )}
      {tidying ? (
        <ul className={styles.list}>
          {order.map((placed, index) => (
            <li key={placed.module} className={styles.version}>
              <strong>{nameOf(placed.module)}</strong>
              <span className={styles.buttons}>
                {index > 0 && (
                  <button type="button" className={styles.small} onClick={() => void arrange([...order.slice(0, index - 1), placed, order[index - 1]!, ...order.slice(index + 1)])}>Move up</button>
                )}
                <button type="button" className={styles.small} onClick={() => void arrange(order.filter((each) => each !== placed))}>Take out</button>
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <ShowModule value={show}>
          <ShowTitle value={false}>
            <Renderer library={pageLibrary} response={app.page} />
          </ShowTitle>
        </ShowModule>
      )}
      {!order.length && <p className={styles.empty}>Nothing in it yet.</p>}
      <div className={styles.buttons}>
        {app.mayChange && order.length > 0 && (
          <button type="button" className="wt-button" data-style="quiet" onClick={() => setTidying(!tidying)}>{tidying ? "Done" : "Move things around"}</button>
        )}
        {app.mine && people.length > 0 && <button type="button" className="wt-button" data-style="quiet" onClick={() => setSharing(true)}>Share it</button>}
        {app.mine && (
          <button
            type="button" className="wt-button" data-style="quiet"
            onClick={() =>
              void appAction("put_away", { id: app.id }).then((done) => {
                say(done.ok ? "The app is put away. What was in it is still yours." : done.message);
                if (done.ok) router.push("/");
                router.refresh();
              })
            }
          >
            Put it away
          </button>
        )}
      </div>
      <ShareSheet id={app.id} title={app.title} people={people} opened={sharing} onClose={() => setSharing(false)} />
    </main>
  );
}
