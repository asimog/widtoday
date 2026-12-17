import { notFound } from "next/navigation";
import { page, signedInPerson } from "@/app/session";
import { seePlan } from "@/server/records/planning";
import { PlanScreen } from "./PlanScreen";

export default async function PlanningPage() {
  const { person } = await signedInPerson();
  // Anyone else gets exactly what they would for an address that was never here.
  if (person.role !== "owner" && person.role !== "owner_delegate") notFound();
  return <PlanScreen first={await page((session) => seePlan(session, {}))} />;
}
