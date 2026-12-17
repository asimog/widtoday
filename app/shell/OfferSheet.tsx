"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { appAction } from "./app-action";
import { AppSheet } from "./AppSheet";
import { useAsk } from "./AskProvider";
import styles from "./shell.module.css";

type Someone = { id: string; name: string; asks: boolean; state: "there" | "asked" | "free" };
const SAID = { there: "On their home", asked: "Waiting for a yes" } as const;

/** Puts a module on someone else's home. It says beforehand whether someone has to agree. */
export function OfferSheet({ id, title, onClose }: { id: string; title: string; onClose: () => void }) {
  const router = useRouter();
  const { say } = useAsk();
  const [people, setPeople] = useState<Someone[] | null>(null);
  const [can, setCan] = useState<"see" | "add">("add");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let gone = false;
    void appAction<Someone[]>("pages_to_offer", { id }).then((done) => {
      if (gone) return;
      if (done.ok) setPeople(done.result);
      else say(done.message);
    });
    return () => void (gone = true);
  }, [id, say]);
  const put = async (person: Someone) => {
    setBusy(true);
    const done = await appAction<{ asked: boolean }>("offer_for_page", { id, person: person.id, can });
    setBusy(false);
    if (!done.ok) return say(done.message);
    setPeople((now) => now && now.map((each) => (each.id === person.id ? { ...each, state: done.result.asked ? "asked" : "there" } : each)));
    router.refresh();
  };
  return (
    <AppSheet opened onClose={onClose} label="Put it on someone's home">
      <div>
        <h2>Put “{title}” on someone&apos;s home</h2>
        <p className={styles.quiet}>It is the same one, not a copy. What it shows goes with it.</p>
        <div className={styles.chips} role="radiogroup" aria-label="What they can do">
          {([["see", "They can see it"], ["add", "They can add to it too"]] as const).map(([value, words]) => (
            <button key={value} type="button" role="radio" aria-checked={can === value} onClick={() => setCan(value)}>{words}</button>
          ))}
        </div>
        {people ? (
          <ul className={styles.list}>
            {people.map((each) => (
              <li key={each.id} className={styles.version}>
                <strong>{each.name}</strong>
                {each.state === "free" ? (
                  <button type="button" className={styles.small} disabled={busy} onClick={() => void put(each)}>{each.asks ? "Ask first" : "Put it there"}</button>
                ) : (
                  <span className={styles.quiet}>{SAID[each.state]}</span>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="wt-waiting">Looking…</p>
        )}
        <button type="button" className="wt-button" data-style="quiet" onClick={onClose}>Done</button>
      </div>
    </AppSheet>
  );
}
