import { homeView } from "@/app/home-view";
import { currentSession } from "@/app/session";
import { safely } from "@/server/log";
import { whatIsDue } from "@/server/reminders";
import { Home } from "@/app/shell/Home";

export default async function HomePage() {
  const session = await currentSession();
  // The layout shows the front door.
  if (!session) return null;
  const [home, due] = await safely("Opening a home", () => Promise.all([homeView(session), whatIsDue(session, {})]));
  return <Home home={home} due={due} />;
}
