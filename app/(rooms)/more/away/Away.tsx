"use client";

import { useRouter } from "next/navigation";
import { appAction } from "@/app/shell/app-action";
import { useAsk } from "@/app/shell/AskProvider";
import { Screen } from "../parts";
import styles from "../more.module.css";

export function Away({ things }: { things: { id: string; kind: string; title: string }[] }) {
  const router = useRouter();
  const { say } = useAsk();
  return (
    <Screen title="Put away" back={{ href: "/more", name: "More" }}>
      <p className={styles.quiet}>Things you put away can be brought back for a while.</p>
      {!things.length && <p>Nothing has been put away.</p>}
      <ul className={styles.list}>
        {things.map((each) => (
          <li key={each.id} className={styles.card}>
            <p><strong>{each.title || each.kind}</strong></p>
            <button type="button" className="wt-button" data-style="quiet" onClick={() => void appAction("bring_back", { id: each.id }).then((done) => (done.ok ? router.refresh() : say(done.message)))}>Bring it back</button>
          </li>
        ))}
      </ul>
    </Screen>
  );
}
