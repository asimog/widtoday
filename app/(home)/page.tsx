import { homeView } from "@/app/home-view";
import { currentSession } from "@/app/session";
import { safely } from "@/server/log";
import { Home } from "@/app/shell/Home";
import styles from "./page.module.css";

export default async function HomePage() {
  const session = await currentSession();
  if (!session) {
    return (
      <main className={styles.page}>
        <h1>WidToday</h1>
        <p>Open the link you were given to come in.</p>
      </main>
    );
  }
  return <Home home={await safely("Opening a home", () => homeView(session))} />;
}
