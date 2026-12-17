"use client";

import styles from "./(rooms)/front-door.module.css";

/** Shown when a page can't open. It says what happened, what is safe and what to do. */
export default function PageFailed({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className={styles.page}>
      <h1>We couldn&apos;t open this</h1>
      <p>Something went wrong on our side. Everything you have saved is safe.</p>
      <div style={{ marginTop: "1.5rem" }}>
        <button type="button" className="wt-button" onClick={reset}>
          Try again
        </button>
      </div>
      {error.digest && <p>If it keeps happening, tell the person who runs this home: error {error.digest}.</p>}
    </main>
  );
}
