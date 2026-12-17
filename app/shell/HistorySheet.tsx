"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AppSheet } from "./AppSheet";
import { appAction } from "./app-action";
import { useAsk } from "./AskProvider";
import styles from "./shell.module.css";

type Version = { version: number; by: string; at: string; sameLibrary: boolean };

/** Every way this has looked. Going back makes a new version, so nothing is lost, and records never change. */
export function HistorySheet({ id, now, opened, onClose }: { id: string; now: number; opened: boolean; onClose: () => void }) {
  const router = useRouter();
  const { say } = useAsk();
  const [versions, setVersions] = useState<Version[] | null>(null);
  useEffect(() => {
    if (!opened) return;
    let gone = false;
    void appAction<Version[]>("versions", { id }).then((done) => {
      if (gone) return;
      if (done.ok) setVersions(done.result);
      else say(done.message);
    });
    return () => void (gone = true);
  }, [id, opened, say]);
  return (
    <AppSheet opened={opened} onClose={onClose} label="Earlier versions">
      <div>
        <h2>Earlier versions</h2>
        <p className={styles.quiet}>Going back changes only how it looks and works. What you recorded stays.</p>
        {versions ? (
          <ul className={styles.sharing}>
            {versions.map((each) => (
              <li key={each.version} className={styles.version}>
                <span>{each.version === now ? "Now" : `Version ${each.version}`}, by {each.by}, {new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(each.at))}</span>
                {each.version !== now && (
                  <button
                    type="button" className="wt-button" data-style="quiet"
                    onClick={() => void appAction("restore_version", { id, version: each.version }, { [id]: now }).then((done) => (done.ok ? (onClose(), router.refresh()) : say(done.message)))}
                  >
                    Go back to this
                  </button>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="wt-waiting">Looking…</p>
        )}
        <div className={styles.buttons}><button type="button" className="wt-button" data-style="quiet" onClick={onClose}>Done</button></div>
      </div>
    </AppSheet>
  );
}
