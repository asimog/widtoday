"use client";

import { useState } from "react";
import { linkFor, signOut } from "@/app/actions";
import styles from "../more.module.css";
import { JoinLink, Screen, useDo } from "../parts";

type Device = { id: string; device: string; since: string; lastUsed: string; thisOne: boolean };

export function Devices({ me, devices }: { me: { id: string; name: string }; devices: Device[] }) {
  const { run, busy, problem } = useDo();
  const [link, setLink] = useState<string | null>(null);
  return (
    <Screen title="Where you're signed in" back={{ href: "/more", name: "More" }}>
      {problem}
      <ul className={styles.list}>
        {devices.map((each) => (
          <li key={each.id} className={styles.card}>
            <h2>
              {each.device}
              {each.thisOne && " (this one)"}
            </h2>
            <p className={styles.quiet}>
              Since {each.since} · Last used {each.lastUsed}
            </p>
            <div className={styles.buttons}>
              <button type="button" className="wt-button" data-style="quiet" disabled={busy} onClick={() => run(() => signOut(each.id))}>
                Sign out <span hidden={each.thisOne}>of {each.device}</span>
              </button>
            </div>
          </li>
        ))}
      </ul>
      {link ? (
        <JoinLink path={link} name={me.name} onDone={() => setLink(null)} />
      ) : (
        <div className={styles.buttons}>
          <button type="button" className="wt-button" disabled={busy} onClick={() => run(() => linkFor(me.id), ({ path }) => setLink(path))}>
            Use another device too
          </button>
        </div>
      )}
    </Screen>
  );
}
