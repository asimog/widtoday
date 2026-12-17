"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { BookOpen } from "lucide-react";
import { StoryScreen, type OpenedStory } from "@/app/(rooms)/story/[id]/StoryScreen";
import { coverOf } from "@/components/art/covers";
import { DrawnPicture } from "@/components/art/picture";
import type { Shown } from "@/shared/chat";
import { appAction } from "../app-action";
import { useAsk } from "../AskProvider";
import { useStage } from "./on-stage";
import styles from "./chat.module.css";

const STYLE = { storybook: "storybook", cinematic: "comic", dream: "ink", retro: "pixel", console: "scratchboard" } as const;

/** A story, read right here in its chat, whichever way it is told. Among people's messages it is a cover to press. */
export function LiveStory({ story }: { story: Extract<Shown, { kind: "story" }> }) {
  const { home } = useAsk();
  const stage = useStage();
  const alone = stage !== null;
  // Read once, as it opens. Changing it later is done from the story's own choices.
  const [together, setTogether] = useState(() => typeof location !== "undefined" && new URLSearchParams(location.search).has("together"));
  const [opened, setOpened] = useState<{ story: OpenedStory; together: boolean } | { failed: string } | null>(null);
  useEffect(() => {
    if (!alone) return;
    let gone = false;
    void appAction<OpenedStory>("story", { id: story.id, together }).then((done) => !gone && setOpened(done.ok ? { story: done.result, together } : { failed: done.message }));
    return () => void (gone = true);
  }, [alone, story.id, together]);
  if (!alone)
    return (
      <Link className={styles.story} href={`/open/${story.id}`}>
        <DrawnPicture picture={coverOf(story.id, STYLE[story.theme], story.cover)} width={320} />
        <span><strong>{story.title}</strong><small>{story.playable ? "You choose what happens" : "A story to read"}</small><span className="wt-button"><BookOpen aria-hidden /> Read it</span></span>
      </Link>
    );
  if (!opened) return <p className="wt-waiting">Opening the story…</p>;
  if ("failed" in opened) return <p className={styles.gone}>{opened.failed}</p>;
  return <StoryScreen key={`${story.id}:${opened.story.version}:${opened.together}`} first={opened.story} together={opened.together} onTogether={setTogether} people={home.others} />;
}
