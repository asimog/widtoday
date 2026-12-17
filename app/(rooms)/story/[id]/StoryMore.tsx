"use client";

import type { ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Player } from "@/components/basic/player";
import { useAsk } from "@/app/shell/AskProvider";
import { StorybookButton } from "@/app/shell/StorybookButton";
import styles from "@/app/shell/shell.module.css";
import type { OpenedStory } from "./StoryScreen";

/** What else can be done with a story: change it, turn it into the other kind, print it, or put it on the shared shelf. */
export function StoryMore({ story, onDone, children }: { story: OpenedStory; onDone: () => void; children?: ReactNode }) {
  const router = useRouter();
  const { home, openAsk } = useAsk();
  const then = (does: "change" | "choices" | "tell") => {
    onDone();
    openAsk({ story: { id: story.id, title: story.title, does } });
  };
  return (
      <div className={styles.options}>
        <h2>{story.title}</h2>
        {story.from.map((each) => (
          <div key={each.id} className={styles.quiet}>
            <p>Made from “{each.title}”.</p>
            {each.recording && <Player file={each.recording} label={`the recording of ${each.title}`} />}
          </div>
        ))}
        <div className={styles.options}>
          {home.mayMake && story.mayChange && !story.ended && <button type="button" className="wt-button" onClick={() => then("change")}>{story.kind === "playable" ? "Change what happens next" : "Change it"}</button>}
          {home.mayMake && story.kind === "told" && <button type="button" className="wt-button" data-style="quiet" onClick={() => then("choices")}>Let me choose what happens</button>}
          {home.mayMake && story.kind === "playable" && <button type="button" className="wt-button" data-style="quiet" onClick={() => then("tell")}>Tell my way through as a story</button>}
          <button type="button" className="wt-button" data-style="quiet" onClick={() => router.push(`/story/${story.id}/print`)}>Print it as a book</button>
          {children}
          <StorybookButton id={story.id} />
        </div>
      </div>
  );
}
