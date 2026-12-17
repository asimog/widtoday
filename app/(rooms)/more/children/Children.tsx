"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { appAction, type Done } from "@/app/shell/app-action";
import { useAsk } from "@/app/shell/AskProvider";
import { Screen } from "../parts";
import styles from "../more.module.css";

type Subjects = { allowed: string[]; added: string[] };
type Props = {
  safety: { starting: { id: string; name: string }[]; bands: { id: string; name: string }[]; everyone: Subjects; children: { id: string; name: string; band: string; subjects: Subjects }[] };
  reports: { id: string; by: string; words: string; at: string }[];
  devices: { id: string; device: string; person: string; on: boolean; thisOne: boolean }[];
};

export function Children({ safety, reports, devices }: Props) {
  const router = useRouter();
  const { say } = useAsk();
  const [word, setWord] = useState<Record<string, string>>({});
  const then = (done: Done<unknown>) => (done.ok ? router.refresh() : say(done.message));
  const choose = (name: string, person: string, value: unknown) => void appAction("set_choice", { name, person, value }).then(then);
  return (
    <Screen title="Children" back={{ href: "/more", name: "More" }}>
      {reports.length > 0 && (
        <section className={styles.group} aria-labelledby="reports">
          <h2 id="reports">Something felt wrong</h2>
          <ul className={styles.list}>
            {reports.map((each) => (
              <li key={each.id} className={styles.card}>
                <p><strong>{each.by}</strong> told us on {new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short" }).format(new Date(each.at))}.{each.words && ` “${each.words}”`}</p>
                <p className={styles.quiet}>Talk to them about it. What they were looking at stays private to them.</p>
                <button type="button" className="wt-button" data-style="quiet" onClick={() => void appAction("close_report", { id: each.id }).then(then)}>We&apos;ve talked about it</button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {!safety.children.length && <p>There are no children in your home yet.</p>}
      {safety.children.map((child) => (
        <section key={child.id} className={styles.form} aria-label={child.name}>
          <h2>{child.name}</h2>
          <label>Age
            <select value={child.band} onChange={(event) => choose("age_band", child.id, event.target.value)}>
              {safety.bands.map((band) => <option key={band.id} value={band.id}>{band.name}</option>)}
            </select>
          </label>
          <fieldset className={styles.choice}>
            <legend>Kept out of everything made for {child.name}</legend>
            {safety.starting.map((subject) => (
              <label key={subject.id} className={styles.tick}>
                <input
                  type="checkbox" checked={!child.subjects.allowed.includes(subject.id)}
                  onChange={(event) => choose("subjects", child.id, { ...child.subjects, allowed: event.target.checked ? child.subjects.allowed.filter((id) => id !== subject.id) : [...child.subjects.allowed, subject.id] })}
                /> {subject.name}
              </label>
            ))}
            {child.subjects.added.map((each) => (
              <label key={each} className={styles.tick}><input type="checkbox" checked onChange={() => choose("subjects", child.id, { ...child.subjects, added: child.subjects.added.filter((one) => one !== each) })} /> {each}</label>
            ))}
            <label>Add a word or subject of your own
              <input
                value={word[child.id] ?? ""} maxLength={60}
                onChange={(event) => setWord({ ...word, [child.id]: event.target.value })}
                onKeyDown={(event) => {
                  const value = word[child.id]?.trim();
                  if (event.key !== "Enter" || !value) return;
                  choose("subjects", child.id, { ...child.subjects, added: [...child.subjects.added, value] });
                  setWord({ ...word, [child.id]: "" });
                }}
              />
            </label>
          </fieldset>
        </section>
      ))}
      {safety.children.length > 0 && devices.length > 0 && (
        <section className={styles.group} aria-labelledby="mode">
          <h2 id="mode">Children&apos;s mode</h2>
          <p className={styles.quiet}>Hands a phone or tablet to a child. It shows only their home until you turn it off from another device of yours.</p>
          <ul className={styles.list}>
            {devices.map((device) => (
              <li key={device.id} className={styles.card}>
                <p><strong>{device.device}</strong>{device.thisOne ? " (this one)" : ""}, {device.person}</p>
                {device.on ? (
                  <button type="button" className="wt-button" onClick={() => void appAction("child_mode", { device: device.id, child: null }).then(then)}>Turn off children&apos;s mode</button>
                ) : (
                  <div className={styles.buttons}>
                    {safety.children.filter((child) => device.person === child.name || !safety.children.some((each) => each.name === device.person)).map((child) => (
                      <button key={child.id} type="button" className="wt-button" data-style="quiet" onClick={() => void appAction("child_mode", { device: device.id, child: child.id }).then(then)}>Hand it to {child.name}</button>
                    ))}
                  </div>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
    </Screen>
  );
}
