"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { appAction, type Done } from "@/app/shell/app-action";
import { useAsk } from "@/app/shell/AskProvider";
import { Screen } from "../parts";
import styles from "../more.module.css";

/** How WidToday works for this person, and what it remembers. Nothing is remembered that isn't listed here. */
export function You({ kept, choices }: { kept: { id: string; text: string; forEveryone: boolean }[]; choices: { easier_to_read: boolean } }) {
  const router = useRouter();
  const { say, home } = useAsk();
  const [text, setText] = useState("");
  const then = (done: Done<unknown>) => (done.ok ? router.refresh() : say(done.message));
  return (
    <Screen title="Made for you" back={{ href: "/more", name: "More" }}>
      <section className={styles.form} aria-label="Reading">
        <label className={styles.tick}>
          <input type="checkbox" checked={choices.easier_to_read} onChange={(event) => void appAction("set_choice", { name: "easier_to_read", person: home.person.id, value: event.target.checked }).then(then)} /> Bigger words and buttons
        </label>
      </section>
      <section className={styles.group} aria-labelledby="remembered">
        <h2 id="remembered">What WidToday remembers</h2>
        {!kept.length && <p className={styles.quiet}>Nothing yet. Tell it something, and it uses that whenever it makes something for you.</p>}
        <ul className={styles.list}>
          {kept.map((each) => (
            <li key={each.id} className={styles.card}>
              <p>{each.text}</p>
              {each.forEveryone && <p className={styles.quiet}>For everyone at home</p>}
              <button type="button" className="wt-button" data-style="quiet" onClick={() => void appAction("forget", { id: each.id }).then(then)}>Forget this</button>
            </li>
          ))}
        </ul>
        <form className={styles.form} onSubmit={(event) => (event.preventDefault(), void appAction("remember", { text }).then((done) => (then(done), done.ok && setText(""))))}>
          <label>Something to remember<input required maxLength={300} value={text} placeholder="Such as: I like short stories" onChange={(event) => setText(event.target.value)} /></label>
          <button type="submit" className="wt-button">Remember it</button>
        </form>
      </section>
    </Screen>
  );
}
