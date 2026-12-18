"use client";

import type { ReactNode } from "react";
import { App } from "konsta/react";
import type { Thread } from "@/shared/chat";
import type { HomeView } from "@/shared/programs";
import { AskProvider } from "./AskProvider";
import { Frame } from "./chat/Frame";
import styles from "./shell.module.css";

/** Everything a signed-in person sees: the toolbar, and one page or one chat beside it. */
export function Shell({ home, easier, keepCopies, chat, children }: { home: HomeView; easier: boolean; keepCopies: boolean; chat: { seconds: number; live: boolean; threads: Thread[] }; children: ReactNode }) {
  return (
    <App theme="ios" safeAreas className={styles.app} data-easier={easier}>
      <AskProvider home={home} keepCopies={keepCopies}>
        <Frame {...chat}>
          <div className={styles.page}>
            {children}
          </div>
        </Frame>
      </AskProvider>
      <div id="sheets" />
    </App>
  );
}
