"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { App, Tabbar, TabbarLink } from "konsta/react";
import { Compass, House, Menu, Plus, Users } from "lucide-react";
import type { HomeView } from "@/shared/programs";
import { AskProvider, FeelsWrong, useAsk } from "./AskProvider";
import { FaceSwitcher, type SampleFace } from "./SampleFamily";
import styles from "./shell.module.css";

const PAGES = [
  { href: "/", name: "Home", Icon: House },
  { href: "/family", name: "Family", Icon: Users },
  { href: "/explore", name: "Explore", Icon: Compass },
  { href: "/more", name: "More", Icon: Menu },
] as const;

/** The bar never changes from person to person, so family members can help each other. */
function Bar() {
  const path = usePathname();
  const { openAsk, working, home, reached } = useAsk();
  const here = (href: string) => (href === "/" ? path === "/" || path.startsWith("/open") : path.startsWith(href) || (href === "/explore" && path.startsWith("/story")));
  const link = ({ href, name, Icon }: (typeof PAGES)[number]) => (
    <TabbarLink key={href} component={Link} linkProps={{ href, "aria-current": here(href) ? "page" : undefined }} active={here(href)} icon={<Icon aria-hidden />} label={name} />
  );
  return (
    <Tabbar component="nav" labels icons className={styles.bar} aria-label="Pages">
      {PAGES.slice(0, 2).map(link)}
      {home.mayMake && (
        <button type="button" className={styles.ask} disabled={working || !reached} onClick={() => openAsk()}>
          <Plus aria-hidden />
          Ask
        </button>
      )}
      {PAGES.slice(2).map(link)}
    </Tabbar>
  );
}

export function Shell({ home, easier, faces, keepCopies, children }: { home: HomeView; easier: boolean; faces: SampleFace[] | null; keepCopies: boolean; children: ReactNode }) {
  return (
    <App theme="ios" safeAreas className={styles.app} data-easier={easier}>
      <AskProvider home={home} keepCopies={keepCopies}>
        <div className={styles.page}>
          {faces && <FaceSwitcher faces={faces} looks={home.looks} />}
          {children}
          <FeelsWrong />
        </div>
        <Bar />
      </AskProvider>
    </App>
  );
}
