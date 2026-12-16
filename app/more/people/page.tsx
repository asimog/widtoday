import { page } from "@/app/session";
import { everyone } from "@/server/people/manage";
import { People } from "./People";

export default async function PeoplePage() {
  return <People people={await page((session) => everyone(session, {}))} />;
}
