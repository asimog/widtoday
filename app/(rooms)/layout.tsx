import { homeView } from "@/app/home-view";
import { currentSession } from "@/app/session";
import { Forget } from "@/app/shell/Forget";
import { FrontDoor } from "@/app/shell/FrontDoor";
import { database } from "@/server/platform/database";
import { needsSetUp, setUpNeedsKey } from "@/server/people/passwords";
import { env, inDevelopment } from "@/config/env";
import { limits } from "@/config/limits";
import { liveIsOn } from "@/server/platform/live";
import { Shell } from "@/app/shell/Shell";
import { safely } from "@/server/log";
import { myThreads } from "@/server/family";
import { myChoices } from "@/server/safety";
import styles from "./front-door.module.css";

/** The four pages and everything opened from them. Without a sign-in there is only the front door. */
export default async function RoomsLayout({ children }: { children: React.ReactNode }) {
  const session = await currentSession();
  if (!session) {
    return (
      <main className={styles.page}>
        <Forget />
        <FrontDoor setUp={await needsSetUp(await database())} needsKey={setUpNeedsKey()} />
      </main>
    );
  }
  const [home, choices, threads] = await safely("Opening the app", () => Promise.all([homeView(session), myChoices(session, {}), myThreads(session, {})]));
  return (
    <Shell home={home} easier={choices.easier_to_read} keepCopies={!inDevelopment} debugger={env().openuiDebugger} chat={{ seconds: limits().chatSeconds, live: liveIsOn(), threads }}>
      {children}
    </Shell>
  );
}
