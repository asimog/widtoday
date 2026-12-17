"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Describe } from "@/app/(rooms)/more/people/Describe";
import type { StartEvent } from "@/shared/programs";
import styles from "./shell.module.css";

/** The first thing the Owner sees: one sentence about who lives here. Everyone's home starts from it. */
export function WhoIsHere({ onDone }: { onDone: () => void }) {
  return (
    <section className={styles.begin} aria-labelledby="who-is-here">
      <h2 id="who-is-here">Who is in your family?</h2>
      <p>One sentence is enough. Everyone gets a home of their own, ready for them.</p>
      <Describe hasPartner={false} known={[]} onAdded={onDone} />
      <button type="button" className={styles.wrong} onClick={onDone}>It&apos;s just me for now</button>
    </section>
  );
}

/** A new home being built. Each module is ticked off as the AI finishes writing it. */
export function Beginning() {
  const router = useRouter();
  const [plan, setPlan] = useState<{ id: string; name: string; made: boolean }[]>([]);
  const [trouble, setTrouble] = useState<string | null>(null);
  const [over, setOver] = useState(false);
  const [elsewhere, setElsewhere] = useState(false);
  const begun = useRef(false);
  // Another window is building it, so this one looks again until it is there.
  useEffect(() => {
    if (!elsewhere) return;
    const again = setInterval(() => router.refresh(), 5000);
    return () => clearInterval(again);
  }, [elsewhere, router]);
  useEffect(() => {
    if (begun.current) return;
    begun.current = true;
    const hear = (event: StartEvent) => {
      if (event.type === "plan") setPlan(event.modules.map((each) => ({ ...each, made: false })));
      if (event.type === "made") setPlan((now) => now.map((each) => (each.id === event.id ? { ...each, made: true } : each)));
      if (event.type === "failed") setTrouble(event.message);
      if (event.type === "done") {
        setOver(true);
        router.refresh();
      }
      if (event.type === "elsewhere") setElsewhere(true);
    };
    void (async () => {
      const response = await fetch("/api/start", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" }).catch(() => null);
      if (!response?.ok || !response.body) return setTrouble("We couldn't set up your home just now. You can still ask for anything, and it stays here.");
      let rest = "";
      const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
      for (let part = await reader.read(); !part.done; part = await reader.read()) {
        const lines = (rest + part.value).split("\n");
        rest = lines.pop()!;
        for (const line of lines) hear(JSON.parse(line) as StartEvent);
      }
    })().catch(() => setTrouble("We lost touch before your home was ready. Open it again in a minute."));
  }, [router]);
  if (trouble) return <p className="wt-notice" role="alert">{trouble}</p>;
  // Nothing is turned on that a home could start with.
  if (over && !plan.length) return null;
  return (
    <section className={styles.begin} aria-live="polite" aria-label="Your home is being built">
      <h2>Building your home…</h2>
      <p>This happens once, and takes less than a minute.</p>
      <ul>
        {plan.map((each) => (
          <li key={each.id} data-made={each.made}>{each.name}{each.made && <span className={styles.hidden}> is ready</span>}</li>
        ))}
      </ul>
    </section>
  );
}
