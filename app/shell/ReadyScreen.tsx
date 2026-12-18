"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ProgramView } from "@/components/ProgramView";
import type { ModuleView } from "@/shared/programs";
import { appAction } from "./app-action";
import { useAsk } from "./AskProvider";
import styles from "./shell.module.css";

/**
 * A page that is there from the start, written in the same language as everything the AI makes. Asking
 * for a change keeps a copy for this person and changes that.
 */
export function ReadyScreen({ page, title, source, module }: { page: string; title: string; source: string; module: ModuleView | null }) {
  const router = useRouter();
  const { home, tools, refresh, ask, openAsk, typed, say } = useAsk();
  const [busy, setBusy] = useState(false);
  const change = async () => {
    setBusy(true);
    const kept = await appAction<ModuleView>("change_ready", { page });
    setBusy(false);
    if (kept.ok) openAsk({ module: kept.result });
    else say(kept.message);
  };
  return (
    <main className={styles.home}>
      <p className={styles.quiet}>{page === "knows" ? <Link href="/more">← More</Link> : <Link href="/family">← Family</Link>}</p>
      <h1 className={styles.hidden}>{title}</h1>
      <article className={styles.card} data-alone>
        <ProgramView
          key={`${page}:${module?.version ?? 0}`}
          source={source} currency={home.person.currency} tools={tools} refresh={refresh} looks={home.looks}
          values={typed.get(page)} onValues={(values) => void typed.set(page, values)}
          onAsk={(words) => ask({ request: words })} onOpenModule={(id) => router.push(`/open/${id}`)}
        />
      </article>
      <div className={styles.buttons}>
        {home.mayMake && <button type="button" className="wt-button" data-style="quiet" disabled={busy} onClick={() => void change()}>Change this page</button>}
        {module && module.version > 1 && (
          <button
            type="button" className="wt-button" data-style="quiet"
            onClick={() => void appAction("drop_ready", { page }).then((done) => (done.ok ? (typed.delete(page), router.refresh()) : say(done.message)))}
          >
            Put it back to how it was
          </button>
        )}
      </div>
    </main>
  );
}
