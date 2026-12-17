"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { DueItem } from "@/shared/reminders";
import { appAction, type Done } from "./app-action";
import { useAsk } from "./AskProvider";
import styles from "./shell.module.css";

const FEELINGS = [["great", "😄", "Great"], ["good", "🙂", "Good"], ["okay", "😐", "Okay"], ["not_good", "😟", "Not good"]] as const;

/**
 * What came due while the app was closed, at its original time, and what comes next today. Nothing
 * here is ever marked as done by itself.
 */
export function Due({ missed, coming }: { missed: DueItem[]; coming: DueItem[] }) {
  const router = useRouter();
  const { say, reload } = useAsk();
  const [gone, setGone] = useState<Set<string>>(new Set());
  const open = missed.filter((item) => !gone.has(item.key));
  if (!open.length && !coming.length) return null;

  const answer = (item: DueItem, work: () => Promise<Done<unknown>>) =>
    void work().then((done) => {
      if (!done.ok) return say(done.message);
      setGone((now) => new Set(now).add(item.key));
      reload();
      router.refresh();
    });
  const aside = (item: DueItem) => answer(item, () => appAction("deal_with", { key: item.key }));

  return (
    <section className={styles.due} aria-label="For you today">
      {open.length > 0 && <h2>Waiting for you</h2>}
      <ul>
        {open.map((item) => (
          <li key={item.key}>
            <p>
              <strong>{item.title}</strong>
              {item.note && <span>{item.note}</span>}
              <time dateTime={`${item.date}${item.time && `T${item.time}`}`}>{[item.day, item.time].filter(Boolean).join(", ")}</time>
            </p>
            <div className={styles.buttons}>
              {item.kind === "medicine" && (
                <>
                  <button type="button" className="wt-button" onClick={() => answer(item, () => appAction("mark_dose", { id: item.id, date: item.date, time: item.time, answer: "taken" }))}>
                    Taken
                  </button>
                  <button type="button" className="wt-button" data-style="quiet" onClick={() => answer(item, () => appAction("mark_dose", { id: item.id, date: item.date, time: item.time, answer: "skipped" }))}>
                    Skipped
                  </button>
                </>
              )}
              {item.kind === "checkin" && item.title.startsWith("How") ? (
                FEELINGS.map(([feeling, face, name]) => (
                  <button key={feeling} type="button" className={styles.face} aria-label={name} onClick={() => answer(item, () => appAction("check_in", { feeling }))}>
                    {face}
                  </button>
                ))
              ) : item.kind === "task" ? (
                <button type="button" className="wt-button" onClick={() => answer(item, () => appAction("tick_task", { id: item.id, date: item.date }))}>
                  Done
                </button>
              ) : null}
              {item.kind !== "task" && (
                <button type="button" className="wt-button" data-style="quiet" onClick={() => aside(item)}>
                  {item.kind === "reminder" ? "Done" : "Put aside"}
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>
      {coming.length > 0 && (
        <p className={styles.coming}>
          <strong>Later today:</strong> {coming.map((item) => `${item.title}${item.time ? ` at ${item.time}` : ""}`).join(" · ")}
        </p>
      )}
    </section>
  );
}
