"use client";

import { defineArtifactRenderer, useThread, type ArtifactRendererConfig } from "@openuidev/react-ui";
import { AppWindow, BookOpen, Compass, GraduationCap, Heart, LayoutGrid, Palette } from "lucide-react";
import type { ReactNode } from "react";
import { ProgramView } from "@/components/ProgramView";
import { Printing } from "@/components/experiences/paper-sheets";
import { REPLY_TOOLS } from "@/shared/chat";
import { LIBRARIES, type LibraryId } from "@/shared/experiences";
import { useAsk } from "../AskProvider";
import { CATEGORIES } from "./connect";
import { LiveApp } from "./LiveApp";
import { LiveScreen } from "./LiveScreen";
import { LiveStory } from "./LiveStory";
import { answerIn, idOf, isFresh, lastShowing, type Answer } from "./messages";
import { ReplyCard } from "./Card";
import { useStage } from "./on-stage";
import styles from "./chat.module.css";

type Props = { answer: Answer } | { writing: { library: LibraryId; source: string } };

/** A screen while it is being written. Nothing in it can be pressed until it has passed its checks. */
export function Writing({ library, source }: { library: LibraryId; source: string }) {
  const { home, tools } = useAsk();
  const alone = useStage() !== null;
  const view = <ProgramView source={source} library={library} streaming currency={home.person.currency} tools={tools} looks={home.looks} />;
  // A book and a slideshow need the whole page, so their pages are laid out one under another as they come.
  return <div className={alone ? styles.alone : styles.live} data-writing inert aria-busy>{library === "book" || library === "slides" ? <Printing value>{view}</Printing> : view}</div>;
}

export const titleOf = (shown: Answer["shown"]) => (!shown ? "" : shown.kind === "screen" ? shown.module.title : "title" in shown ? shown.title : "");

/** The thing in an answer, live. */
export function Showing({ answer, draft }: { answer: Answer; draft?: string }) {
  const { shown, id } = answer;
  // It keeps its place while it changes, so what is typed and running carries on.
  if (shown?.kind === "screen") return <LiveScreen key={shown.module.id} module={shown.module} fresh={isFresh(answer)} draft={draft} />;
  if (shown?.kind === "app") return <LiveApp key={`${shown.id}:${id}`} id={shown.id} version={shown.version} />;
  // A story doesn't say its version, so each answer about it opens it again.
  if (shown?.kind === "story") return <LiveStory key={`${shown.id}:${id}`} story={shown} />;
  return null;
}

function Shown({ answer }: { answer: Answer }) {
  const messages = useThread((state) => state.messages);
  const { shown, line, reply, id } = answer;
  const thing = idOf(shown);
  const words = line && <p className={styles.line}>{line}</p>;
  // Something done in the records: the app's own card, then the screen that shows it, refreshed.
  if (reply?.type === "did") return <><ReplyCard id={id} reply={reply} />{shown && shown.kind !== "gone" && (!thing || lastShowing(messages, thing) === id) && <Showing answer={answer} />}</>;
  if (reply) return <ReplyCard id={id} reply={reply} />;
  if (!shown || shown.kind === "gone") return <p className={styles.gone}>{line ? `${line} ` : ""}Something that was here isn&apos;t there any more.</p>;
  // The same thing further down is the live one. Two of it would fight over what is typed, and two 3D scenes would slow a phone.
  if (thing && lastShowing(messages, thing) !== id) return <>{words}<p className={styles.earlier}>{titleOf(shown) || "This"} is further down.</p></>;
  return (
    <>
      {words}
      <Showing answer={answer} />
    </>
  );
}

const ofScreens = (type: string, toolName: string, label: string, icon: ReactNode): ArtifactRendererConfig<Props> =>
  defineArtifactRenderer({
    type, toolName, label, icon, panelHeader: false,
    parser: ({ args, response }: { args: unknown; response: unknown }, { isStreaming }: { isStreaming: boolean }) => {
      const answer = answerIn(response);
      if (answer) {
        const id = idOf(answer.shown);
        return { props: { answer }, meta: id && answer.shown ? { id, version: "version" in answer.shown ? answer.shown.version : answer.shown.kind === "screen" ? answer.shown.module.version : 1, heading: titleOf(answer.shown) } : null };
      }
      // While it is written, the first line is the library and the rest is the program so far.
      if (!isStreaming || typeof args !== "string") return null;
      const cut = args.indexOf("\n");
      const library = args.slice(0, cut) as LibraryId;
      const source = args.slice(cut + 1);
      return cut > 0 && LIBRARIES.includes(library) && source ? { props: { writing: { library, source } }, meta: null } : null;
    },
    // Agent Interface makes the last answer as tall as the page, so what was asked can sit at the top. The screen itself keeps its own height.
    preview: (props: Props) => <div className={styles.answer}>{"writing" in props ? <Writing {...props.writing} /> : <Shown answer={props.answer} />}</div>,
    // The side panel isn't used, so there are never three panes. Opening something goes to its own chat.
    actual: () => null,
  });

/** One for each tool an answer comes through, and one for each kind in the list of things made. The first for a tool wins. */
export const renderers = [
  ofScreens("screen", REPLY_TOOLS.screen, "Screen", <LayoutGrid aria-hidden />),
  ofScreens("story", REPLY_TOOLS.story, "Story", <BookOpen aria-hidden />),
  ofScreens("app", REPLY_TOOLS.app, "App", <AppWindow aria-hidden />),
  ofScreens("card", REPLY_TOOLS.card, "Card", null),
  ofScreens("discover", "open_discover", "Discovery", <Compass aria-hidden />),
  ofScreens("make", "open_make", "Creation", <Palette aria-hidden />),
  ofScreens("learn", "open_learn", "Lesson", <GraduationCap aria-hidden />),
  ofScreens("memory", "open_memory", "Treasured memory", <Heart aria-hidden />),
];

export const categories = CATEGORIES.map(({ name, types }) => ({ name, filter: { type: types } }));
