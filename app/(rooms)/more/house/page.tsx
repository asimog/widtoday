import { page } from "@/app/session";
import { seeSpending } from "@/server/jobs";
import { seeStudio } from "@/server/made";
import { listHousehold } from "@/server/people/manage";
import { studioChoices } from "@/server/safety";
import { House } from "./House";

export default async function HousePage() {
  const given = await page(async (session) => ({
    spending: await seeSpending(session, {}), studio: await seeStudio(session, {}), choices: await studioChoices(session, {}), people: await listHousehold(session, {}),
  }));
  return <House {...given} />;
}
