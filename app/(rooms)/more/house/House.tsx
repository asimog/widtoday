"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { appAction } from "@/app/shell/app-action";
import { useAsk } from "@/app/shell/AskProvider";
import { Screen } from "../parts";
import styles from "../more.module.css";

type Cost = { dollars: number; most: number } | null;
type Choices = { name: string; person: string | null; on: boolean }[];
type Props = {
  spending: { dollars: number; requests: number; most: number | null; chosen: number | null };
  studio: { pictures: Cost; narration: Cost };
  choices: Choices;
  people: { id: string; name: string }[];
};

export function House({ spending, studio, choices, people }: Props) {
  const router = useRouter();
  const { say } = useAsk();
  const [limit, setLimit] = useState(String(spending.chosen ?? spending.most ?? ""));
  return (
    <Screen title="Spending and backup" back={{ href: "/more", name: "More" }}>
      <section className={styles.form} aria-labelledby="spent">
        <h2 id="spent">This month</h2>
        <p><strong>${spending.dollars.toFixed(2)}</strong> for {spending.requests} {spending.requests === 1 ? "request" : "requests"}.</p>
        <form onSubmit={(event) => (event.preventDefault(), void appAction("set_choice", { name: "monthly_spend", person: null, value: limit === "" ? null : Number(limit) }).then((done) => (done.ok ? (say("That's set."), router.refresh()) : say(done.message))))}>
          <label>The most to spend each month, in US dollars<input inputMode="decimal" value={limit} onChange={(event) => setLimit(event.target.value.replace(/[^\d.]/g, ""))} /></label>
          <button type="submit" className="wt-button">Set it</button>
        </form>
        <p className={styles.quiet}>When it&apos;s reached, making new things waits until next month. Everything you already have keeps working.</p>
      </section>
      {studio.pictures && <Service name="ai_pictures" title="Pictures made by AI" about="Stories get a painted picture over our drawing. The words describing each picture go to the picture service." cost={studio.pictures} choices={choices} people={people} />}
      {studio.narration && <Service name="ai_narration" title="A better reading voice" about="Stories are read by a service's voice. The story's words go to that service." cost={studio.narration} choices={choices} people={people} />}
      <section className={styles.form} aria-labelledby="backup">
        <h2 id="backup">Backup</h2>
        <p>Save a copy of your whole home, with every record and photo. It&apos;s locked, so nobody who finds it can read it, and you can&apos;t read what others keep private.</p>
        <p className={styles.quiet}>It opens only with your home&apos;s own key, so keep that somewhere safe too.</p>
        {/* A file to save, not a page to visit. */}
        <a className="wt-button" href="/api/backup" download>Save a backup</a>
      </section>
    </Screen>
  );
}

/** Turns one optional service on or off, for everyone and for each person. */
function Service({ name, title, about, cost, choices, people }: { name: string; title: string; about: string; cost: { dollars: number; most: number }; choices: Choices; people: Props["people"] }) {
  const router = useRouter();
  const { say } = useAsk();
  const now = (person: string | null) => choices.find((each) => each.name === name && each.person === person)?.on;
  const set = (person: string | null, value: boolean | null) => void appAction("set_choice", { name, person, value }).then((done) => (done.ok ? router.refresh() : say(done.message)));
  return (
    <section className={styles.form} aria-labelledby={name}>
      <h2 id={name}>{title}</h2>
      <p>{about}</p>
      <p className={styles.quiet}>${cost.dollars.toFixed(2)} of ${cost.most} used this month. At the limit, or if it isn&apos;t working, stories go on without it.</p>
      <label className={styles.tick}>
        <input type="checkbox" checked={now(null) ?? false} onChange={(event) => set(null, event.target.checked)} /> On for everyone
      </label>
      {people.map((person) => (
        <label key={person.id}>
          {person.name}
          <select value={String(now(person.id) ?? "")} onChange={(event) => set(person.id, event.target.value === "" ? null : event.target.value === "true")}>
            <option value="">Same as everyone</option>
            <option value="true">On</option>
            <option value="false">Off</option>
          </select>
        </label>
      ))}
    </section>
  );
}
