import { page, signedInPerson } from "@/app/session";
import { listHousehold } from "@/server/people/manage";
import { recent } from "@/server/search";
import { Find } from "./Find";

export default async function FindPage() {
  await signedInPerson();
  const { used, people } = await page(async (session) => ({ used: await recent(session, {}), people: await listHousehold(session, {}) }));
  return <Find used={used.map(({ id, kind, title }) => ({ id, kind, title }))} people={people} />;
}
