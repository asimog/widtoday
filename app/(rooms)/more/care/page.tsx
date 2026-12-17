import { page, signedInPerson } from "@/app/session";
import { familyToShareWith } from "@/app/family-list";
import { featuresFor } from "@/server/permissions/guard";
import { database } from "@/server/platform/database";
import { seeCheckins } from "@/server/records/checkins";
import { dosesToday, listMedicines } from "@/server/records/medicines";
import { Care } from "./Care";

export default async function CarePage() {
  const { person } = await signedInPerson();
  const has = new Set((await featuresFor(await database(), person)).filter((each) => each.answer !== "off").map((each) => each.id));
  const given = await page(async (session) => ({
    medicines: has.has("medicines") ? await listMedicines(session, {}) : null,
    today: has.has("medicines") ? await dosesToday(session, {}) : [],
    checkins: has.has("checkins") ? await seeCheckins(session, {}) : null,
    people: await familyToShareWith(session),
  }));
  return <Care {...given} />;
}
