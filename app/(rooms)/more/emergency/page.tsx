import { page, signedInPerson } from "@/app/session";
import { listHousehold } from "@/server/people/manage";
import { featuresFor } from "@/server/permissions/guard";
import { database } from "@/server/platform/database";
import { Emergency } from "./Emergency";
import { importantThings } from "./important";

export default async function EmergencyPage() {
  const { person } = await signedInPerson();
  const mayAdd = (await featuresFor(await database(), person)).some((each) => each.id === "information" && each.answer !== "off");
  const given = await page(async (session) => ({ ...(await importantThings(session)), people: await listHousehold(session, {}) }));
  return <Emergency {...given} mayAdd={mayAdd} />;
}
