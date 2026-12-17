import { notFound } from "next/navigation";
import { page, signedInPerson } from "@/app/session";
import { seePlans } from "@/server/records/planning";
import { householdPeople } from "@/server/people";
import { database } from "@/server/platform/database";
import { WhatIfScreen } from "./WhatIfScreen";

export default async function PlanningPage() {
  const { person } = await signedInPerson();
  // Anyone else gets exactly what they would for an address that was never here.
  if (person.role !== "owner" && person.role !== "owner_delegate") notFound();
  await page((session) => seePlans(session, {}));
  const people = (await householdPeople(await database(), person.household.id)).map(({ id, name, role }) => ({ id, name, role }));
  return <WhatIfScreen people={people} currency={person.household.currency} />;
}
