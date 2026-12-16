import { toolsFor } from "@/agent/tools";
import { features } from "@/config/features";
import { householdPeople, personOf, type Session } from "@/server/people";
import { database } from "@/server/platform/database";
import { hasAccess } from "@/server/permissions/guard";
import { SignedOut } from "@/server/permissions/refusals";
import { myModules } from "@/server/programs";
import type { CheckWith } from "@/server/programs/check";
import { myLists } from "@/server/records/lists";
import { myTrackers } from "@/server/records/trackers";

/** Everything one request may use, gathered as the person asking. */
export async function gather(session: Session) {
  const db = await database();
  const person = await personOf(db, session);
  if (!person) throw new SignedOut();
  const [screenTools, agentTools, everyone, modules] = await Promise.all([
    toolsFor(db, person, "screen"),
    toolsFor(db, person, "agent"),
    householdPeople(db, person.household.id),
    myModules(session, {}),
  ]);
  const has = (feature: string) => screenTools.some((tool) => tool.feature === feature);
  return {
    person,
    screenTools,
    agentTools,
    family: {
      today: new Intl.DateTimeFormat("en-CA", { timeZone: person.household.timeZone }).format(new Date()),
      currency: person.household.currency,
      asking: { id: person.id, name: person.name, role: person.role },
      people: everyone.filter((each) => each.id !== person.id),
      lists: has("lists") ? await myLists(session, {}) : [],
      trackers: has("trackers") ? await myTrackers(session, {}) : [],
      modules,
    },
  };
}

/** What the checker needs. Asked for again at the end, because a request may have made new things. */
export async function checksFor(session: Session, screenTools: CheckWith["tools"]): Promise<CheckWith> {
  const db = await database();
  const person = await personOf(db, session);
  if (!person) throw new SignedOut();
  const trackers = screenTools.some((tool) => tool.feature === "trackers") ? await myTrackers(session, {}) : [];
  return {
    tools: screenTools,
    mayUse: (id) => hasAccess(db, person, id, "see"),
    trackerFields: new Map(trackers.map(({ id, fields }) => [id, fields.map((field) => field.key)])),
    hiddenWords: features
      .filter((feature) => feature.onlyFor && !feature.onlyFor.includes(person.role))
      .flatMap((feature) => [feature.name, ...(feature.privateWords ?? [])]),
  };
}
