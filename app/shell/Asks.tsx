"use client";

import Link from "next/link";
import { useState } from "react";
import { answerAsk, gotAnswer, knowDevices } from "@/app/actions";
import { useDo } from "@/app/more/parts";
import type { HomeView } from "@/shared/programs";
import styles from "./shell.module.css";

type Props = Pick<HomeView, "toAnswer" | "asked" | "newDevices"> & { working: boolean; onMake: (request: string) => void };

/** Questions waiting for this person, answers to theirs, and devices they should know about. */
export function Asks({ toAnswer, asked, newDevices, working, onMake }: Props) {
  const { run, busy, problem } = useDo();
  const [notes, setNotes] = useState<Record<string, string>>({});
  if (!toAnswer.length && !asked.length && !newDevices.length) return problem;

  return (
    <section className={styles.asks} aria-label="For you">
      {problem}
      {newDevices.length > 0 && (
        <div className={styles.ask_card} role="alert">
          <p>
            <strong>Someone signed in as you</strong> on {newDevices.map(({ device }) => device).join(" and ")}. If that
            wasn&apos;t you, <Link href="/more/devices">sign it out</Link>.
          </p>
          <button type="button" className="wt-button" data-style="quiet" disabled={busy} onClick={() => run(knowDevices)}>
            It was me
          </button>
        </div>
      )}

      {toAnswer.map((ask) => (
        <div key={ask.id} className={styles.ask_card}>
          <p>
            <strong>{ask.who}</strong> would like to {ask.request ? `ask for “${ask.request}”` : ask.what}.
            {ask.affects.length > 0 && ` It would be shared with ${ask.affects.join(" and ")}.`}
          </p>
          <label>
            A note for {ask.who}, if you like
            <input
              value={notes[ask.id] ?? ""}
              maxLength={300}
              onChange={(event) => setNotes((now) => ({ ...now, [ask.id]: event.target.value }))}
            />
          </label>
          <div className={styles.buttons}>
            {(
              [
                ["once", "Yes, this once"],
                ["always", "Always"],
                ["no", "No"],
              ] as const
            ).map(([decision, words]) => (
              <button
                key={decision}
                type="button"
                className="wt-button"
                data-style={decision === "once" ? "main" : "quiet"}
                disabled={busy}
                onClick={() => run(() => answerAsk(ask.id, decision, notes[ask.id] ?? ""))}
              >
                {words}
              </button>
            ))}
          </div>
        </div>
      ))}

      {asked.map((ask) => (
        <div key={ask.id} className={styles.ask_card}>
          <p>
            {ask.answer === null && <>Waiting for a yes: “{ask.what}”</>}
            {ask.answer === "yes" && (
              <>
                <strong>{ask.by} said yes</strong> to “{ask.what}”
              </>
            )}
            {ask.answer === "no" && (
              <>
                <strong>{ask.by} said not this time</strong> to “{ask.what}”
              </>
            )}
          </p>
          {ask.note && <p>“{ask.note}”</p>}
          {ask.answer === "yes" && ask.request && (
            <button type="button" className="wt-button" disabled={working} onClick={() => onMake(ask.request!)}>
              Make it
            </button>
          )}
          {(ask.answer === "no" || (ask.answer === "yes" && !ask.request)) && (
            <button type="button" className="wt-button" data-style="quiet" disabled={busy} onClick={() => run(() => gotAnswer(ask.id))}>
              OK
            </button>
          )}
        </div>
      ))}
    </section>
  );
}
