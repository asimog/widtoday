"use client";

import Link from "next/link";
import { QRCodeSVG } from "qrcode.react";
import { useState, useSyncExternalStore, useTransition, type ReactNode } from "react";
import type { Done } from "@/app/actions";
import styles from "./more.module.css";

export function Screen({ title, back, children }: { title: string; back: { href: string; name: string }; children: ReactNode }) {
  return (
    <main className={styles.screen}>
      <Link className={styles.back} href={back.href}>
        ← {back.name}
      </Link>
      <h1>{title}</h1>
      {children}
    </main>
  );
}

/** Runs something on the server, one at a time, and keeps what it said if it didn't work. */
export function useDo() {
  const [message, setMessage] = useState<string | null>(null);
  const [busy, start] = useTransition();
  const run = <T extends object>(work: () => Promise<Done<T>>, then?: (done: { ok: true } & T) => void) =>
    start(async () => {
      setMessage(null);
      const done = await work().catch((): Done<T> => ({ ok: false, message: "We can't reach your home right now. Try again soon." }));
      if (!done) return;
      if (done.ok) then?.(done);
      else setMessage(done.message);
    });
  const problem = message && (
    <p className="wt-notice" role="alert">
      {message}
    </p>
  );
  return { run, busy, problem };
}

const origin = () => window.location.origin;

/** A link to send, and the same link as a code to scan. It is shown once and never kept. */
export function JoinLink({ path, name, onDone }: { path: string; name: string; onDone: () => void }) {
  const address = useSyncExternalStore(() => () => {}, origin, () => "") + path;
  const [copied, setCopied] = useState(false);
  return (
    <section className={styles.link} aria-label={`Link for ${name}`}>
      <p>
        <strong>{name}&apos;s link.</strong> It works once. Anyone who opens it comes in as {name}, so give it only to them.
      </p>
      <QRCodeSVG value={address} size={192} marginSize={2} title={`A code ${name} can scan`} />
      <input readOnly aria-label="Link" value={address} onFocus={(event) => event.target.select()} />
      <div className={styles.buttons}>
        <button
          type="button"
          className="wt-button"
          onClick={() => void navigator.clipboard?.writeText(address).then(() => setCopied(true), () => {})}
        >
          {copied ? "Copied" : "Copy the link"}
        </button>
        <button type="button" className="wt-button" data-style="quiet" onClick={onDone}>
          Done
        </button>
      </div>
    </section>
  );
}
