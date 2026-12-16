import { toolNamesToOpen } from "@/agent/tools";
import { personOf, type Session } from "@/server/people";
import { database } from "@/server/platform/database";
import { SignedOut } from "@/server/permissions/refusals";
import { myHome } from "@/server/programs";
import type { HomeView } from "@/shared/programs";

/** Opening a home never calls the AI. It shows what was saved. */
export async function homeView(session: Session): Promise<HomeView> {
  const db = await database();
  const person = await personOf(db, session);
  if (!person) throw new SignedOut();
  return {
    ...(await myHome(session, {})),
    person: { name: person.name, currency: person.household.currency },
    tools: await toolNamesToOpen(db, person),
  };
}
