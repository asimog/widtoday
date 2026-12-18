"use client";

import { useState, type ReactNode } from "react";
import { App } from "konsta/react";
import { OpenUIDevtools } from "@openuidev/devtools";
import { useThemeMode } from "./ThemeMode";
import type { Thread } from "@/shared/chat";
import type { HomeView } from "@/shared/programs";
import { AskProvider } from "./AskProvider";
import { Frame } from "./chat/Frame";
import styles from "./shell.module.css";

/** Everything a signed-in person sees: the toolbar, and one page or one chat beside it. */
export function Shell({ home, easier, keepCopies, debugger: showDebugger, chat, children }: { home: HomeView; easier: boolean; keepCopies: boolean; debugger: boolean; chat: { seconds: number; live: boolean; threads: Thread[] }; children: ReactNode }) {
  const { mode } = useThemeMode();
  // The widget rebuilds itself when its theme changes, so it takes the look the page opened with.
  const [debugLook] = useState(mode);
  return (
    <App theme="ios" dark={mode === "dark"} safeAreas className={styles.app} data-easier={easier}>
      <AskProvider home={home} keepCopies={keepCopies}>
        <Frame {...chat}>
          <div className={styles.page}>
            {children}
          </div>
        </Frame>
      </AskProvider>
      <div id="sheets" />
      {/* OpenUI Inspect and Debug: every stream, error and screen, opened from a corner button. */}
      <OpenUIDevtools enabled={showDebugger} theme={debugLook} position="bottom-left" errorsOnly={false} maxEvents={100} version="0.3" />
    </App>
  );
}
