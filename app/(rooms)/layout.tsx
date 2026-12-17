import { homeView } from "@/app/home-view";
import { currentSession } from "@/app/session";
import { ComeIn } from "@/app/shell/SampleFamily";
import { Forget } from "@/app/shell/Forget";
import { inDevelopment } from "@/config/env";
import { limits } from "@/config/limits";
import { liveIsOn } from "@/server/platform/live";
import { Shell } from "@/app/shell/Shell";
import { safely } from "@/server/log";
import { myThreads } from "@/server/family";
import { sampleFaces, showsSample } from "@/server/sample";
import { myChoices } from "@/server/safety";
import styles from "./front-door.module.css";

/** The four pages and everything opened from them. Without a sign-in there is only the front door. */
export default async function RoomsLayout({ children }: { children: React.ReactNode }) {
  const session = await currentSession();
  if (!session) {
    return (
      <main className={styles.page}>
        <Forget />
        <h1>WidToday</h1>
        {(await showsSample()) ? <ComeIn /> : <p>Open the link you were given to come in.</p>}
      </main>
    );
  }
  const [home, choices, faces, threads] = await safely("Opening the app", () => Promise.all([homeView(session), myChoices(session, {}), sampleFaces(session, {}), myThreads(session, {})]));
  return (
    <Shell home={home} easier={choices.easier_to_read} faces={faces} keepCopies={!inDevelopment} chat={{ seconds: limits().chatSeconds, live: liveIsOn(), threads }}>
      {children}
    </Shell>
  );
}
