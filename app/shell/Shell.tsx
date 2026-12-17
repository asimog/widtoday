"use client";

import type { ReactNode } from "react";
import { App } from "konsta/react";
import type { Thread } from "@/shared/chat";
import type { HomeView } from "@/shared/programs";
import { AskProvider, FeelsWrong } from "./AskProvider";
import { Frame } from "./chat/Frame";
import { FaceSwitcher, type SampleFace } from "./SampleFamily";
import styles from "./shell.module.css";

/** Everything a signed-in person sees: the toolbar, and one page or one chat beside it. */
export function Shell({ home, easier, faces, keepCopies, chat, children }: { home: HomeView; easier: boolean; faces: SampleFace[] | null; keepCopies: boolean; chat: { seconds: number; live: boolean; threads: Thread[] }; children: ReactNode }) {
  return (
    <App theme="ios" safeAreas className={styles.app} data-easier={easier}>
      <AskProvider home={home} keepCopies={keepCopies}>
        {faces && <FaceSwitcher faces={faces} looks={home.looks} />}
        <Frame {...chat}>
          <div className={styles.page}>
            {children}
            <FeelsWrong />
          </div>
        </Frame>
      </AskProvider>
      <div id="sheets" />
    </App>
  );
}
