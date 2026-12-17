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
import styles from "./chat.module.css";

const STYLE = { storybook: "storybook", cinematic: "comic", dream: "ink", retro: "pixel", console: "scratchboard" } as const;

/**
 * A story in its chat. One with choices and a dream are read right here. A book that turns and a
 * slideshow need the whole page, so the chat shows the cover, and pressing it opens them.
 */
export function LiveStory({ story }: { story: Extract<Shown, { kind: "story" }> }) {
  const { home } = useAsk();
  const here = story.playable || story.theme === "dream";
  const [opened, setOpened] = useState<OpenedStory | "failed" | null>(null);
  useEffect(() => {
    if (!here) return;
    let gone = false;
    void appAction<OpenedStory>("story", { id: story.id }).then((done) => !gone && setOpened(done.ok ? done.result : "failed"));
    return () => void (gone = true);
  }, [here, story.id]);
  if (here && opened && opened !== "failed") return <div className={styles.live}><StoryScreen key={`${story.id}:${opened.version}`} first={opened} together={false} people={home.others} inChat /></div>;
  if (here && !opened) return <p className="wt-waiting">Opening the story…</p>;
  return (
    <Link className={styles.story} href={`/story/${story.id}`}>
      <DrawnPicture picture={coverOf(story.id, STYLE[story.theme])} width={320} />
      <span><strong>{story.title}</strong><small>{story.playable ? "You choose what happens" : "A story to read"}</small><span className="wt-button"><BookOpen aria-hidden /> Open it</span></span>
    </Link>
  );
}
