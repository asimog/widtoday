"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { RotateCcw } from "lucide-react";
import { lookAs, startAgain, visitSample } from "@/app/sample-actions";
import { KnownLooks } from "@/components/art/scene";
import { Face } from "@/components/basic/face";
import type { Look } from "@/shared/looks";
import type { Role } from "@/shared/programs";
import { AppSheet } from "./AppSheet";
import styles from "./shell.module.css";

export type SampleFace = { id: string; name: string; role: Role; me: boolean };
const AGES: Partial<Record<Role, "child" | "elder">> = { child: "child", grandparent: "elder" };

/** Everything on screen belongs to the person before, so the whole page is opened again. */
// eslint-disable-next-line @next/next/no-location-assign-relative-destination -- Nothing kept in the page may carry over.
const openAgain = () => window.location.assign("/");

/** Brings a visitor into their own copy. It waits for a real browser, so a link preview makes nothing. */
export function ComeIn() {
  const started = useRef(false);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, start] = useTransition();
  const enter = () =>
    start(async () => {
      setMessage(null);
      const done = await visitSample().catch(() => ({ ok: false as const, message: "We can't reach the sample family right now. Try again soon." }));
      if (done.ok) window.location.reload();
      else setMessage(done.message);
    });
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    enter();
  });
  if (!message) return <p role="status">Setting up a copy of the sample family, just for you…</p>;
  return (
    <>
      <p role="alert">{message}</p>
      <button type="button" className="wt-button" disabled={busy} onClick={enter}>
        Try again
      </button>
    </>
  );
}

/** The row of faces above the screen. It exists only in the sample family. */
export function FaceSwitcher({ faces, looks }: { faces: SampleFace[]; looks: Record<string, Look> }) {
  const [busy, start] = useTransition();
  const [asking, setAsking] = useState(false);
  const [going, setGoing] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const run = (work: () => Promise<{ ok: true } | { ok: false; message: string }>) =>
    start(async () => {
      setMessage(null);
      const done = await work().catch(() => ({ ok: false as const, message: "We can't reach the sample family right now. Try again soon." }));
      if (done.ok) return openAgain();
      setGoing(null);
      setMessage(done.message);
    });
  return (
    <aside className={styles.sample} aria-label="Sample family">
      <KnownLooks value={looks}>
        <div className={styles.sample_faces} role="group" aria-label="See it as">
          {faces.map((face) => (
            <button
              key={face.id}
              type="button"
              aria-pressed={going ? going === face.id : face.me}
              disabled={busy}
              onClick={() => {
                if (face.me) return;
                setGoing(face.id);
                run(() => lookAs(face.id));
              }}
            >
              <Face name={face.name} age={AGES[face.role] ?? "adult"} />
              {face.name}
            </button>
          ))}
        </div>
      </KnownLooks>
      <button type="button" className={styles.again} disabled={busy} onClick={() => setAsking(true)}>
        <RotateCcw aria-hidden />
        Start again
      </button>
      {message && <p role="alert">{message}</p>}
      <AppSheet opened={asking} onClose={() => setAsking(false)}>
        <h2>Start again?</h2>
        <p>Everything you made or changed here goes, and the sample family is put back as it was.</p>
        <div className={styles.buttons}>
          <button type="button" className="wt-button" data-style="quiet" onClick={() => setAsking(false)}>
            Keep going
          </button>
          <button type="button" className="wt-button" disabled={busy} onClick={() => run(startAgain)}>
            {busy ? "Putting it back…" : "Start again"}
          </button>
        </div>
      </AppSheet>
    </aside>
  );
}
