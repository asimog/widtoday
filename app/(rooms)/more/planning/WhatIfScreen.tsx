"use client";

import { useState } from "react";
import { appAction } from "@/app/shell/app-action";
import { useAsk } from "@/app/shell/AskProvider";
import type { Gap, Situation, WhatIf } from "@/shared/planning";
import { dayInWords } from "@/shared/days";
import { Screen } from "../parts";
import styles from "../more.module.css";

type Look = WhatIf & { since: { solved: Gap[]; left: Gap[]; added: Gap[] } | null };
const SITUATION: [Situation, string][] = [["away", "away for a while"], ["unable", "unable to act for some time"], ["died", "no longer here"]];
const FIX: Record<Gap["fix"], string> = {
  rolecall: "Decide who this should be", papertrail: "Write down who knows", keepsake: "Decide who receives it", wish: "Write it in your own words", everyday: "Make a shared place for this",
};
const SOURCE = { recorded: "", inferred: "We worked this out from your records. Check it's right.", unknown: "Nothing is written down about this." };

/** Calm and practical: one person, one situation, what depends on them and what would be left. Nothing runs until asked. */
export function WhatIfScreen({ people, currency }: { people: { id: string; name: string; role: string }[]; currency: string }) {
  const { say, openAsk } = useAsk();
  const [person, setPerson] = useState(people[0]?.id ?? "");
  const [situation, setSituation] = useState<Situation>("away");
  const [look, setLook] = useState<Look | null>(null);
  const [fixing, setFixing] = useState<Gap | null>(null);
  const [words, setWords] = useState({ who: "", text: "" });
  const [busy, setBusy] = useState(false);
  const money = (amount: number) => new Intl.NumberFormat("en", { style: "currency", currency, maximumFractionDigits: 0 }).format(amount);

  const run = async (before?: WhatIf) => {
    setBusy(true);
    const done = await appAction<Look>("what_if", { person, situation, ...(before ? { before } : {}) });
    setBusy(false);
    if (done.ok) setLook(done.result);
    else say(done.message);
  };
  const fix = async (gap: Gap) => {
    const known = people.find((each) => each.id === words.who);
    const part = gap.fix === "rolecall" ? "role" : gap.fix === "keepsake" ? "keepsake" : "wish";
    const done = await appAction("add_plan", {
      part, title: gap.what, person: known?.id ?? null, outside: known ? null : words.who || null, words: words.text || null,
      ...(part === "role" ? { role: gap.key === "guardian" ? "guardian" : "executor", agreed: "not_asked" } : {}),
      ...(part === "keepsake" ? { about_thing: gap.key.replace("keepsake ", "") } : {}), ...(part === "wish" ? { about_person: person } : {}),
    });
    if (!done.ok) return say(done.message);
    setFixing(null);
    setWords({ who: "", text: "" });
    await run(look!);
  };

  return (
    <Screen title="What if I died today?" back={{ href: "/more", name: "More" }}>
      <p>This uses only what your family has written down. It isn&apos;t a prediction, and nothing about it is kept or shown to anyone else.</p>
      <form className={styles.form} onSubmit={(event) => (event.preventDefault(), void run())}>
        <label>If
          <select value={person} onChange={(event) => (setPerson(event.target.value), setLook(null))}>{people.filter((each) => each.role !== "child").map((each) => <option key={each.id} value={each.id}>{each.name}</option>)}</select>
        </label>
        <label>were
          <select value={situation} onChange={(event) => (setSituation(event.target.value as Situation), setLook(null))}>{SITUATION.map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select>
        </label>
        <button type="submit" className="wt-button" disabled={busy}>{busy ? "Looking…" : "Show what would be left"}</button>
      </form>
      {look && (
        <>
          {look.since && (
            <p role="status" className={styles.card}>
              {look.since.solved.length ? `Since last time, ${look.since.solved.map((gap) => gap.what).join(" and ")} ${look.since.solved.length === 1 ? "is" : "are"} sorted out.` : "Nothing has changed since last time."} {look.gaps.length} left.
            </p>
          )}
          {look.money.known && (
            <section className={styles.card} aria-labelledby="money">
              <h2 id="money">Money each month</h2>
              <p>Coming in: {money(look.money.incomeThen)}{look.money.incomeThen !== look.money.incomeNow && ` (now ${money(look.money.incomeNow)})`}</p>
              <p>Going out: {money(look.money.spending)}</p>
              <p>
                {look.money.leftEachMonth >= 0 ? `${money(look.money.leftEachMonth)} would be left over.` : `${money(-look.money.leftEachMonth)} short each month.`}
                {look.money.monthsSavingsLast !== null && ` Savings would cover that for about ${look.money.monthsSavingsLast} ${look.money.monthsSavingsLast === 1 ? "month" : "months"}.`}
              </p>
            </section>
          )}
          {look.depends.length > 0 && (
            <section className={styles.group} aria-labelledby="depends">
              <h2 id="depends">What depends on {look.person}</h2>
              <ul className={styles.list}>
                {look.depends.map((each, index) => (
                  <li key={index} className={styles.card}>
                    <p><strong>{each.what}</strong></p>
                    <p className={styles.quiet}>{each.coveredBy ? `${each.coveredBy} could step in.` : "Nobody is down to step in."} {SOURCE[each.source]}</p>
                  </li>
                ))}
              </ul>
              {look.loops.map((loop) => <p key={loop.join()} className={styles.quiet}>{loop.join(" and ")} rely on each other.</p>)}
            </section>
          )}
          <section className={styles.group} aria-labelledby="gaps">
            <h2 id="gaps">{look.gaps.length ? "What would be left" : "Nothing would be left undone, from what's written down"}</h2>
            <ul className={styles.list}>
              {look.gaps.map((gap) => (
                <li key={gap.key} className={styles.card}>
                  <p><strong>{gap.what}</strong></p>
                  <p className={styles.quiet}>{gap.why}{gap.next && ` Next due ${dayInWords(gap.next, new Date().toLocaleDateString("en-CA"))}.`} {gap.source === "inferred" && SOURCE.inferred}</p>
                  {fixing?.key === gap.key ? (
                    <form className={styles.form} onSubmit={(event) => (event.preventDefault(), void fix(gap))}>
                      {gap.fix !== "wish" && <label>Who, from home or outside it<input list="people" required value={people.find((each) => each.id === words.who)?.name ?? words.who} onChange={(event) => setWords({ ...words, who: people.find((each) => each.name === event.target.value)?.id ?? event.target.value })} /></label>}
                      <datalist id="people">{people.map((each) => <option key={each.id} value={each.name} />)}</datalist>
                      <label>{gap.fix === "wish" ? "In your own words" : "Anything to add"}<textarea rows={4} required={gap.fix === "wish"} value={words.text} onChange={(event) => setWords({ ...words, text: event.target.value })} /></label>
                      <div className={styles.buttons}>
                        <button type="button" className="wt-button" data-style="quiet" onClick={() => setFixing(null)}>Not now</button>
                        <button type="submit" className="wt-button">Keep it and look again</button>
                      </div>
                    </form>
                  ) : (
                    <button type="button" className="wt-button" data-style="quiet" onClick={() => (gap.fix === "everyday" || gap.fix === "papertrail" ? openAsk() : setFixing(gap))}>{FIX[gap.fix]}</button>
                  )}
                </li>
              ))}
            </ul>
            {look.gaps.length > 0 && <button type="button" className="wt-button" disabled={busy} onClick={() => void run(look)}>Look again</button>}
          </section>
          <p className={styles.quiet}>Planning information — not a will, and not legal advice.</p>
        </>
      )}
    </Screen>
  );
}
