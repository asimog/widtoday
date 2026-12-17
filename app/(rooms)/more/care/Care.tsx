"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { appAction, type Done } from "@/app/shell/app-action";
import { useAsk } from "@/app/shell/AskProvider";
import { Screen } from "../parts";
import styles from "../more.module.css";

type Medicine = { id: string; name: string; dose: string; how?: string | null; prescribed_by?: string | null; who: string; mine: boolean; times: string[]; left: number | null; low: boolean; stopped: boolean; checked: string; version: number };
type Dose = { id: string; name: string; dose: string; how: string; date: string; time: string; state: string; who: string; mine: boolean };
type Checkin = { id: string; who: string; mine: boolean; time: string; today: boolean; feeling: string; note: string; date: string };
type Props = { medicines: Medicine[] | null; today: Dose[]; checkins: Checkin[] | null; people: { id: string; name: string }[] };

const SAID: Record<string, string> = { to_come: "Later", due: "Now", taken: "Taken", skipped: "Skipped", late: "Taken late", not_confirmed: "Not confirmed" };
const FELT: Record<string, string> = { great: "Great", good: "Good", okay: "Okay", not_good: "Not good" };
const empty = { name: "", dose: "", times: "", how: "", prescribed_by: "", left: "", refill_at: "" };

/** Every box starts empty, and everything is shown exactly as it was written. Nothing here works out a dose. */
export function Care({ medicines, today, checkins, people }: Props) {
  const router = useRouter();
  const { say } = useAsk();
  const [form, setForm] = useState(empty);
  const [adding, setAdding] = useState(false);
  const mine = checkins?.find((each) => each.mine);
  const [plan, setPlan] = useState({ time: mine?.time ?? "", seen_by: [] as string[], tell_if_missed: false });
  const then = (done: Done<unknown>, after?: () => void) => {
    if (!done.ok) return say(done.message);
    after?.();
    router.refresh();
  };
  const box = (key: keyof typeof empty, label: string, required = false) => (
    <label>{label}<input required={required} maxLength={200} value={form[key]} inputMode={key === "left" || key === "refill_at" ? "numeric" : undefined} onChange={(event) => setForm({ ...form, [key]: event.target.value })} /></label>
  );

  return (
    <Screen title="Medicines and check-ins" back={{ href: "/more", name: "More" }}>
      {medicines && (
        <>
          {today.length > 0 && (
            <section aria-labelledby="today" className={styles.group}>
              <h2 id="today">Today</h2>
              <ul className={styles.list}>
                {today.map((dose) => (
                  <li key={`${dose.id} ${dose.time}`} className={styles.card}>
                    <p><strong>{dose.time}</strong> {dose.name}{!dose.mine && ` for ${dose.who}`}</p>
                    <p>{[dose.dose, dose.how].filter(Boolean).join(". ")}</p>
                    <p className={styles.quiet}>{SAID[dose.state]}</p>
                    {dose.state !== "to_come" && (
                      <div className={styles.buttons}>
                        {(["taken", "skipped"] as const).map((answer) => (
                          <button key={answer} type="button" className="wt-button" data-style={dose.state === answer || (dose.state === "late" && answer === "taken") ? "main" : "quiet"} onClick={() => void appAction("mark_dose", { id: dose.id, date: dose.date, time: dose.time, answer }).then((done) => then(done))}>
                            {answer === "taken" ? "Taken" : "Skipped"}
                          </button>
                        ))}
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}
          <section aria-labelledby="all" className={styles.group}>
            <h2 id="all">Medicines</h2>
            {!medicines.length && <p className={styles.quiet}>None yet. Write down what was prescribed, and you&apos;ll see it here at the right times.</p>}
            <ul className={styles.list}>
              {medicines.map((each) => (
                <li key={each.id} className={styles.card}>
                  <p><strong>{each.name}</strong>{!each.mine && ` for ${each.who}`}{each.stopped && " (stopped)"}</p>
                  <p>{[each.dose, each.how, `At ${each.times.join(" and ")}`].filter(Boolean).join(". ")}</p>
                  {each.prescribed_by && <p className={styles.quiet}>From {each.prescribed_by}</p>}
                  {each.left !== null && <p className={styles.quiet}>{each.left} left{each.low && ". Time to get more."}</p>}
                  <p className={styles.quiet}>{each.checked}</p>
                  <div className={styles.buttons}>
                    {each.checked.startsWith("Not") && <button type="button" className="wt-button" data-style="quiet" onClick={() => void appAction("check_medicine", { id: each.id }).then((done) => then(done))}>I checked this</button>}
                    <button type="button" className="wt-button" data-style="quiet" onClick={() => void appAction("change_medicine", { id: each.id, stopped: !each.stopped }, { [each.id]: each.version }).then((done) => then(done))}>{each.stopped ? "Start again" : "Stop it"}</button>
                  </div>
                </li>
              ))}
            </ul>
            {adding ? (
              <form
                className={styles.form}
                onSubmit={(event) => {
                  event.preventDefault();
                  void appAction("add_medicine", {
                    name: form.name, dose: form.dose, times: form.times.split(/[,;]/).map((time) => time.trim()).filter(Boolean), how: form.how || null, prescribed_by: form.prescribed_by || null,
                    left: form.left ? Number(form.left) : null, refill_at: form.refill_at ? Number(form.refill_at) : null,
                  }).then((done) => then(done, () => (setForm(empty), setAdding(false))));
                }}
              >
                <p>Copy what was prescribed, word for word.</p>
                {box("name", "Which medicine", true)}
                {box("dose", "How much to take", true)}
                {box("times", "What times, such as 08:00, 20:00", true)}
                {box("how", "How to take it")}
                {box("prescribed_by", "Who prescribed it")}
                {box("left", "How many doses you have")}
                {box("refill_at", "Remind me to get more when this many are left")}
                <div className={styles.buttons}>
                  <button type="button" className="wt-button" data-style="quiet" onClick={() => setAdding(false)}>Not now</button>
                  <button type="submit" className="wt-button">Keep it</button>
                </div>
              </form>
            ) : (
              <button type="button" className="wt-button" onClick={() => setAdding(true)}>Write down a medicine</button>
            )}
          </section>
        </>
      )}
      {checkins && (
        <section aria-labelledby="checkins" className={styles.group}>
          <h2 id="checkins">Check-ins</h2>
          <ul className={styles.list}>
            {checkins.filter((each) => !each.mine).map((each) => (
              <li key={each.id} className={styles.card}>
                <p><strong>{each.who}</strong> {each.feeling ? `${FELT[each.feeling]}${each.today ? " today" : `, ${each.date}`}` : "hasn't answered yet"}</p>
                {each.note && <p>{each.note}</p>}
              </li>
            ))}
          </ul>
          <form className={styles.form} onSubmit={(event) => (event.preventDefault(), void appAction("plan_checkin", plan).then((done) => then(done, () => say("That's set."))))}>
            <p>{mine ? `You're asked how you are at ${mine.time}.` : "Would you like to be asked how you are each day? You choose who sees your answer."}</p>
            <label>What time<input type="time" required value={plan.time} onChange={(event) => setPlan({ ...plan, time: event.target.value })} /></label>
            {people.map((person) => (
              <label key={person.id} className={styles.tick}><input type="checkbox" checked={plan.seen_by.includes(person.id)} onChange={(event) => setPlan({ ...plan, seen_by: event.target.checked ? [...plan.seen_by, person.id] : plan.seen_by.filter((id) => id !== person.id) })} /> {person.name} can see my answers</label>
            ))}
            <label className={styles.tick}><input type="checkbox" checked={plan.tell_if_missed} onChange={(event) => setPlan({ ...plan, tell_if_missed: event.target.checked })} /> Tell them if I don&apos;t answer</label>
            <button type="submit" className="wt-button">{mine ? "Change it" : "Start"}</button>
          </form>
        </section>
      )}
    </Screen>
  );
}
