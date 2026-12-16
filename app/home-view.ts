import { toolNamesToOpen } from "@/agent/tools";
import { personOf, type Session } from "@/server/people";
import { database } from "@/server/platform/database";
import { newDevices } from "@/server/people/manage";
import { myAsks, waitingForYes } from "@/server/permissions/approvals";
import { featuresFor } from "@/server/permissions/guard";
import { SignedOut } from "@/server/permissions/refusals";
import { myHome } from "@/server/programs";
import type { HomeView } from "@/shared/programs";

/** Opening a home never calls the AI. It shows what was saved. */
export async function homeView(session: Session): Promise<HomeView> {
  const db = await database();
  const person = await personOf(db, session);
  if (!person) throw new SignedOut();
  const runsHousehold = person.role === "owner" || person.role === "owner_delegate";
  return {
    ...(await myHome(session, {})),
    person: { name: person.name, currency: person.household.currency },
    tools: await toolNamesToOpen(db, person),
    mayMake: (await featuresFor(db, person)).some((each) => each.id === "modules" && each.answer !== "off"),
    toAnswer: runsHousehold ? await waitingForYes(session, {}) : [],
    asked: await myAsks(session, {}),
    newDevices: await newDevices(session, {}),
  };
}
