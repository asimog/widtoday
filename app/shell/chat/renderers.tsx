"use client";

import { defineArtifactRenderer, useThread, type ArtifactRendererConfig, type ArtifactRendererControls } from "@openuidev/react-ui";
import { AppWindow, BookOpen, Compass, Gem, LayoutGrid, Palette } from "lucide-react";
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
import { answerIn, idOf, lastShowing, type Answer } from "./messages";
import { ReplyCard } from "./Card";
import styles from "./chat.module.css";

type Props = { answer: Answer } | { writing: { library: LibraryId; source: string } };

/** A screen while it is being written. Nothing in it can be pressed until it has passed its checks. */
function Writing({ library, source }: { library: LibraryId; source: string }) {
  const { home, tools } = useAsk();
  const view = <ProgramView source={source} library={library} streaming currency={home.person.currency} tools={tools} looks={home.looks} />;
  // A book and a slideshow need the whole page, so their pages are laid out one under another as they come.
  return <div className={styles.live} data-writing inert aria-busy>{library === "book" || library === "slides" ? <Printing value>{view}</Printing> : view}</div>;
}

function Shown({ answer, where }: { answer: Answer; where: "chat" | "page" }) {
  const messages = useThread((state) => state.messages);
  const { shown, line, reply, id } = answer;
  const thing = idOf(shown);
  const words = line && <p className={styles.line}>{line}</p>;
  if (reply) return <ReplyCard id={id} reply={reply} />;
  if (!shown || shown.kind === "gone") return <p className={styles.gone}>{line ? `${line} ` : ""}Something that was here isn&apos;t there any more.</p>;
  // The same thing further down is the live one. Two of it would fight over what is typed, and two 3D scenes would slow a phone.
  if (where === "chat" && thing && lastShowing(messages, thing) !== id) return <>{words}<p className={styles.earlier}>{"title" in shown ? shown.title : shown.kind === "screen" ? shown.module.title : "This"} is further down.</p></>;
  return (
    <>
      {words}
      {shown.kind === "screen" && <LiveScreen key={`${shown.module.id}:${shown.module.version}`} module={shown.module} where={where} />}
      {shown.kind === "app" && <LiveApp id={shown.id} version={shown.version} where={where} />}
      {shown.kind === "story" && <LiveStory key={shown.id} story={shown} />}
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
        return { props: { answer }, meta: id && answer.shown ? { id, version: "version" in answer.shown ? answer.shown.version : answer.shown.kind === "screen" ? answer.shown.module.version : 1, heading: answer.shown.kind === "screen" ? answer.shown.module.title : "title" in answer.shown ? answer.shown.title : "" } : null };
      }
      // While it is written, the first line is the library and the rest is the program so far.
      if (!isStreaming || typeof args !== "string") return null;
      const cut = args.indexOf("\n");
      const library = args.slice(0, cut) as LibraryId;
      const source = args.slice(cut + 1);
      return cut > 0 && LIBRARIES.includes(library) && source ? { props: { writing: { library, source } }, meta: null } : null;
    },
    // Agent Interface makes the last answer as tall as the page, so what was asked can sit at the top. The screen itself keeps its own height.
    preview: (props: Props) => <div className={styles.answer}>{"writing" in props ? <Writing {...props.writing} /> : <Shown answer={props.answer} where="chat" />}</div>,
    // Only ever a page of its own. The side panel isn't used, so there are never three panes.
    actual: (props: Props, controls: ArtifactRendererControls) => ("writing" in props ? null : <div className={styles.full} data-active={controls.isActive}><Shown answer={props.answer} where="page" /></div>),
  });

/** One for each tool an answer comes through, and one for each kind in the list of things made. The first for a tool wins. */
export const renderers = [
  ofScreens("screen", REPLY_TOOLS.screen, "Screen", <LayoutGrid aria-hidden />),
  ofScreens("story", REPLY_TOOLS.story, "Story", <BookOpen aria-hidden />),
  ofScreens("app", REPLY_TOOLS.app, "App", <AppWindow aria-hidden />),
  ofScreens("card", REPLY_TOOLS.card, "Card", null),
  ofScreens("discover", "open_discover", "Discovery", <Compass aria-hidden />),
  ofScreens("make", "open_make", "Creation", <Palette aria-hidden />),
  ofScreens("treasure", "open_treasure", "Treasured object", <Gem aria-hidden />),
];

export const categories = CATEGORIES.map(({ name, types }) => ({ name, filter: { type: types } }));
