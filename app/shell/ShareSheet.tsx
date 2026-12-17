"use client";

import { useEffect, useState } from "react";
import { AppSheet } from "./AppSheet";
import { appAction } from "./app-action";
import { useAsk } from "./AskProvider";
import styles from "./shell.module.css";

type Can = "see" | "add" | "change";
type Sharing = { people: { person: string; can: Can }[]; everyone: Can | null; version: number };
const CAN: [Can, string][] = [["see", "See it"], ["add", "Add to it"], ["change", "Change it"]];

/** Who can use something, and what they can do. It takes effect at once. */
export function ShareSheet({ id, title, people, opened, onClose }: { id: string; title: string; people: { id: string; name: string }[]; opened: boolean; onClose: () => void }) {
  const { say } = useAsk();
  const [now, setNow] = useState<Sharing | null>(null);
  const [words, setWords] = useState("");
  useEffect(() => {
    if (!opened) return;
    let gone = false;
    void appAction<Sharing>("sharing", { id }).then((done) => {
      if (gone) return;
      if (done.ok) setNow(done.result);
      else {
        say(done.message);
        onClose();
      }
    });
    return () => void (gone = true);
  }, [id, onClose, opened, say]);

  const set = async (next: Pick<Sharing, "people" | "everyone">) => {
    const before = now!;
    setNow({ ...before, ...next });
    const done = await appAction<{ version: number }>("set_sharing", { id, ...next }, { [id]: before.version });
    if (done.ok) setNow((each) => each && { ...each, version: done.result.version });
    else {
      setNow(before);
      say(done.message);
    }
  };
  const post = async () => {
    const done = await appAction("post", { about: id, text: words.trim() || null });
    say(done.ok ? "It's on the family page now." : done.message);
    if (done.ok) onClose();
  };

  return (
    <AppSheet opened={opened} onClose={onClose}>
      <div>
        <h2>Who can use “{title}”?</h2>
        <p className={styles.quiet}>What it shows, such as its list, goes with it.</p>
        {now ? (
          <ul className={styles.sharing}>
            <li>
              <label>
                Everyone at home
                <select value={now.everyone ?? ""} onChange={(event) => void set({ people: now.people, everyone: (event.target.value || null) as Can | null })}>
                  <option value="">No</option>
                  {CAN.map(([can, name]) => <option key={can} value={can}>{name}</option>)}
                </select>
              </label>
            </li>
            {people.map((person) => (
              <li key={person.id}>
                <label>
                  {person.name}
                  <select
                    value={now.people.find((each) => each.person === person.id)?.can ?? ""}
                    onChange={(event) => {
                      const others = now.people.filter((each) => each.person !== person.id);
                      void set({ everyone: now.everyone, people: event.target.value ? [...others, { person: person.id, can: event.target.value as Can }] : others });
                    }}
                  >
                    <option value="">{now.everyone ? "Same as everyone" : "No"}</option>
                    {CAN.map(([can, name]) => <option key={can} value={can}>{name}</option>)}
                  </select>
                </label>
              </li>
            ))}
          </ul>
        ) : (
          <p className="wt-waiting">Looking…</p>
        )}
        <label className={styles.field}>
          Or show it on the family page, with a few words
          <input value={words} maxLength={300} onChange={(event) => setWords(event.target.value)} />
        </label>
        <div className={styles.buttons}>
          <button type="button" className="wt-button" data-style="quiet" onClick={onClose}>Done</button>
          <button type="button" className="wt-button" onClick={() => void post()}>Show the family</button>
        </div>
      </div>
    </AppSheet>
  );
}
