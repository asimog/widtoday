import { currentSession } from "@/app/session";
import { chatFaces, feed, weekSoFar } from "@/server/family";
import { liveIsOn } from "@/server/platform/live";
import { safely } from "@/server/log";
import { Family } from "./Family";

export default async function FamilyPage({ searchParams }: PageProps<"/family">) {
  const session = await currentSession();
  if (!session) return null;
  const asked = (await searchParams).with;
  const [faces, news, week] = await safely("Opening the family page", () => Promise.all([chatFaces(session, {}), feed(session, {}), weekSoFar(session, {})]));
  return <Family faces={faces} news={news} week={week} live={liveIsOn()} openWith={typeof asked === "string" ? asked : null} />;
}
