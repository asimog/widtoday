"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { answerAsk, gotAnswer, knowDevices } from "@/app/actions";
import { useDo } from "@/app/(rooms)/more/parts";
import type { HomeView } from "@/shared/programs";
import { appAction } from "./app-action";
import styles from "./shell.module.css";

type Props = Pick<HomeView, "toAnswer" | "asked" | "newDevices" | "offers" | "offered" | "forStorybook"> & { working: boolean; onMake: (request: string) => void };

/** Questions waiting for this person, answers to theirs, and devices they should know about. */
export function Asks({ toAnswer, asked, newDevices, offers, offered, forStorybook, working, onMake }: Props) {
  const { run, busy, problem } = useDo();
  const [notes, setNotes] = useState<Record<string, string>>({});
  const router = useRouter();
  const act = (name: string, input: object) => run(() => appAction(name, input), () => router.refresh());
  if (!toAnswer.length && !asked.length && !newDevices.length && !offers.length && !offered.length && !forStorybook.length) return problem;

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

      {offers.map((offer) => (
        <div key={offer.id} className={styles.ask_card}>
          <p>
            <strong>{offer.who}</strong> would like to put “{offer.title}” on {offer.page ? `${offer.page}'s` : "your"} home.
          </p>
          <label>
            A note for {offer.who}, if you like
            <input value={notes[offer.id] ?? ""} maxLength={300} onChange={(event) => setNotes((now) => ({ ...now, [offer.id]: event.target.value }))} />
          </label>
          <div className={styles.buttons}>
            <button type="button" className="wt-button" disabled={busy} onClick={() => act("answer_offer", { id: offer.id, yes: true, note: notes[offer.id] })}>
              Yes, put it there
            </button>
            <button type="button" className="wt-button" data-style="quiet" disabled={busy} onClick={() => act("answer_offer", { id: offer.id, yes: false, note: notes[offer.id] })}>
              No, thank you
            </button>
          </div>
        </div>
      ))}

      {forStorybook.map((each) => (
        <div key={each.id} className={styles.ask_card}>
          <p><strong>{each.who}</strong> would like “{each.title}” to stand in the Family Storybook, where everyone at home can open it. You made it, so you decide.</p>
          <div className={styles.buttons}>
            <button type="button" className="wt-button" disabled={busy} onClick={() => act("answer_storybook", { id: each.id, yes: true })}>Yes, put it there</button>
            <button type="button" className="wt-button" data-style="quiet" disabled={busy} onClick={() => act("answer_storybook", { id: each.id, yes: false })}>Keep it to myself</button>
          </div>
        </div>
      ))}

      {offered.map((offer) => (
        <div key={offer.id} className={styles.ask_card}>
          <p>
            {offer.answer === null ? (
              <>Waiting for a yes: “{offer.title}” on {offer.page}&apos;s home</>
            ) : (
              <>
                <strong>{offer.by} said {offer.answer === "yes" ? "yes" : "not this time"}</strong> to “{offer.title}” on {offer.page === offer.by ? "their" : `${offer.page}'s`} home
              </>
            )}
          </p>
          {offer.note && <p>“{offer.note}”</p>}
          {offer.answer && (
            <button type="button" className="wt-button" data-style="quiet" disabled={busy} onClick={() => act("seen_offer", { id: offer.id })}>
              OK
            </button>
          )}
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

/** A module nobody has pressed for a long while. It stands under the others, because it can wait. */
export function Unused({ unused }: { unused: NonNullable<HomeView["unused"]> }) {
  const { run, busy, problem } = useDo();
  const router = useRouter();
  const act = (name: string) => run(() => appAction(name, { id: unused.id }), () => router.refresh());
  return (
    <div className={styles.ask_card}>
      {problem}
      <p>You haven&apos;t used <strong>{unused.title}</strong> for a while. Shall we tidy it away? Nothing in it is lost.</p>
      <div className={styles.buttons}>
        <button type="button" className="wt-button" disabled={busy} onClick={() => act("tidy_away")}>Tidy it away</button>
        <button type="button" className="wt-button" data-style="quiet" disabled={busy} onClick={() => act("note_use")}>Keep it here</button>
      </div>
    </div>
  );
}
