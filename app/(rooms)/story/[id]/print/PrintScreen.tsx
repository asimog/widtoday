"use client";

import Link from "next/link";
import { ProgramView } from "@/components/ProgramView";
import { Printing } from "@/components/experiences/paper-sheets";
import { useAsk } from "@/app/shell/AskProvider";
import styles from "@/app/shell/shell.module.css";
import { THEME_LIBRARY } from "@/shared/experiences";
import type { Theme } from "@/shared/stories";

/** The same program the story is read from, drawn one page to a sheet. Saving it as a file is a choice in the printer's own window. */
export function PrintScreen({ story }: { story: { id: string; title: string; theme: Theme; parts: { key: string; scene: string }[] } }) {
  const { home, tools } = useAsk();
  return (
    <main className={styles.print}>
      <div className={styles.print_bar}>
        <Link href={`/story/${story.id}`}>← Back to the story</Link>
        <button type="button" className="wt-button" onClick={() => print()}>Print or save it</button>
      </div>
      <Printing value={true}>
        {THEME_LIBRARY[story.theme] === "guided" && <section className="wt-sheet" data-cover><h1>{story.title}</h1></section>}
        {story.parts.map((part) => (
          <ProgramView key={part.key} source={part.scene} library={THEME_LIBRARY[story.theme]} currency={home.person.currency} tools={tools} looks={home.looks} />
        ))}
      </Printing>
    </main>
  );
}
