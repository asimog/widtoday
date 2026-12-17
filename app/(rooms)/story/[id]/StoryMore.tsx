"use client";

import { useRouter } from "next/navigation";
import { AppSheet } from "@/app/shell/AppSheet";
import { useAsk } from "@/app/shell/AskProvider";
import { StorybookButton } from "@/app/shell/StorybookButton";
import styles from "@/app/shell/shell.module.css";
import type { OpenedStory } from "./StoryScreen";

/** What else can be done with a story: change it, turn it into the other kind, print it, or put it on the shared shelf. */
export function StoryMore({ story, opened, onClose }: { story: OpenedStory; opened: boolean; onClose: () => void }) {
  const router = useRouter();
  const { home, openAsk } = useAsk();
  const then = (does: "change" | "choices" | "tell") => {
    onClose();
    openAsk({ story: { id: story.id, title: story.title, does } });
  };
  return (
    <AppSheet opened={opened} onClose={onClose} label="More to do with this story">
      <div>
        <h2>{story.title}</h2>
        {story.from.map((each) => (
          <div key={each.id} className={styles.quiet}>
            <p>Made from “{each.title}”.</p>
            {each.recording && <audio controls preload="none" src={`/api/files/${each.recording}`} aria-label={`The recording of ${each.title}`} />}
          </div>
        ))}
        <div className={styles.options}>
          {home.mayMake && story.mayChange && !story.ended && <button type="button" className="wt-button" onClick={() => then("change")}>{story.kind === "playable" ? "Change what happens next" : "Change it"}</button>}
          {home.mayMake && story.kind === "told" && <button type="button" className="wt-button" data-style="quiet" onClick={() => then("choices")}>Let me choose what happens</button>}
          {home.mayMake && story.kind === "playable" && <button type="button" className="wt-button" data-style="quiet" onClick={() => then("tell")}>Tell my way through as a story</button>}
          <button type="button" className="wt-button" data-style="quiet" onClick={() => router.push(`/story/${story.id}/print`)}>Print it as a book</button>
          <StorybookButton id={story.id} />
        </div>
      </div>
    </AppSheet>
  );
}
