"use client";

import Stories from "react-insta-stories";

const COLOURS = ["#2f3cf0", "#7a2e8e", "#0f6b5c", "#a8432f", "#26245c"];

/** One moment at a time. Tapping the right side moves on, and holding it waits. */
export default function StoriesView({ moments, onEnd }: { moments: { title: string; text: string; photo: string }[]; onEnd: () => void }) {
  return (
    <div className="wt-moments">
      <Stories
        width="100%"
        height="100%"
        keyboardNavigation
        onAllStoriesEnd={onEnd}
        stories={moments.map(({ title, text, photo }, index) => ({
          // Long enough to read slowly.
          duration: 4000 + (title.length + text.length) * 60,
          content: () => (
            <div className="wt-moment-card" style={{ background: COLOURS[index % COLOURS.length] }}>
              {/* eslint-disable-next-line @next/next/no-img-element -- It comes through our own permission check, so no optimiser may keep a copy. */}
              {/^[\w-]{8,}$/.test(photo) && <img src={`/api/files/${photo}`} alt="" />}
              <div>
                <h3>{title}</h3>
                <p>{text}</p>
              </div>
            </div>
          ),
        }))}
      />
    </div>
  );
}
