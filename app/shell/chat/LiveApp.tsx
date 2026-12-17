"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Renderer } from "@openuidev/react-lang";
import { coverOf } from "@/components/art/covers";
import { DrawnPicture } from "@/components/art/picture";
import { ShowModule, ShowTitle } from "@/components/page/components";
import { library as pageLibrary } from "@/components/page-library";
import type { ModuleView } from "@/shared/programs";
import { appAction } from "../app-action";
import { useAsk } from "../AskProvider";
import { ShareSheet } from "../ShareSheet";
import { LiveFrame, LiveScreen } from "./LiveScreen";
import { StageContext, useStage } from "./on-stage";
import styles from "./chat.module.css";

type Placed = { module: string; size: "small" | "wide" };
type AppView = { id: string; title: string; subject: string; icon: string | null; version: number; page: string; modules: ModuleView[]; stories: { id: string; title: string }[]; mine: boolean; mayChange: boolean };

/** An app, with everything in it working. Its chat is where more is asked for. */
export function LiveApp({ id, version }: { id: string; version: number }) {
  const stage = useStage();
  const router = useRouter();
  const { say, home } = useAsk();
  const [app, setApp] = useState<AppView | "gone" | null>(null);
  const [tidying, setTidying] = useState(false);
  const [sharing, setSharing] = useState(false);
  const load = useCallback(() => void appAction<AppView>("app", { id }).then((done) => setApp(done.ok ? done.result : "gone")), [id]);
  useEffect(load, [load, version]);
  const page = app && app !== "gone" ? app.page : "";
  const order = useMemo<Placed[]>(() => [...page.matchAll(/Module\("([^"]+)", "(small|wide)"\)/g)].map(([, module, size]) => ({ module: module!, size: size as Placed["size"] })), [page]);
  const show = useCallback(
    (one: string) => {
      if (!app || app === "gone") return null;
      const story = app.stories.find((each) => each.id === one);
      if (story) return <Link className={styles.story} href={`/open/${one}`}><DrawnPicture picture={coverOf(one, "storybook")} width={240} /><strong>{story.title}</strong></Link>;
      const made = app.modules.find((each) => each.id === one);
      return made ? <LiveScreen key={`${one}:${made.version}`} module={made} /> : null;
    },
    [app],
  );
  if (!app) return <p className="wt-waiting">Getting it ready…</p>;
  if (app === "gone") return <p className={styles.gone}>This app isn&apos;t there any more.</p>;

  const arrange = async (modules: Placed[]) => {
    const done = await appAction("arrange", { id, modules }, { [id]: app.version });
    if (!done.ok) say(done.message);
    load();
  };
  const nameOf = (one: string) => [...app.modules, ...app.stories].find((each) => each.id === one)?.title ?? "";
  return (
    <LiveFrame
      title={`${app.icon ?? "✨"} ${app.title}`}
      open={`/open/${id}`}
      menu={app.mine || app.mayChange ? (close) => (
        <>
          <h2>{app.title}</h2>
          {app.mayChange && order.length > 0 && <button type="button" className="wt-button" data-style="quiet" onClick={() => (close(), setTidying(true))}>Move things around</button>}
          {app.mine && home.others.length > 0 && <button type="button" className="wt-button" data-style="quiet" onClick={() => (close(), setSharing(true))}>Share it</button>}
          {app.mine && (
            <button type="button" className="wt-button" data-style="quiet" onClick={() => void appAction("put_away", { id }).then((done) => (say(done.ok ? "The app is put away. What was in it is still yours." : done.message), done.ok && (router.push("/"), router.refresh())))}>Put it away</button>
          )}
        </>
      ) : undefined}
    >
      {stage && <h1 className={styles.app_name}>{app.icon ?? "✨"} {app.title}</h1>}
      {/* Each part of the app keeps its own name and choices. Only the app itself is alone on the screen. */}
      <StageContext value={null}>
      {tidying ? (
        <div className={styles.tidy}>
          <ul>
            {order.map((placed, index) => (
              <li key={placed.module}>
                <strong>{nameOf(placed.module)}</strong>
                {index > 0 && <button type="button" onClick={() => void arrange([...order.slice(0, index - 1), placed, order[index - 1]!, ...order.slice(index + 1)])}>Move up</button>}
                <button type="button" onClick={() => void arrange(order.filter((each) => each !== placed))}>Take out</button>
              </li>
            ))}
          </ul>
          <button type="button" className="wt-button" onClick={() => setTidying(false)}>Done</button>
        </div>
      ) : order.length ? (
        <ShowModule value={show}><ShowTitle value={false}><Renderer library={pageLibrary} response={app.page} /></ShowTitle></ShowModule>
      ) : (
        <p className={styles.gone}>Nothing in it yet. Ask for something about {app.subject}.</p>
      )}
      </StageContext>
      <ShareSheet id={id} title={app.title} people={home.others} opened={sharing} onClose={() => setSharing(false)} />
    </LiveFrame>
  );
}
