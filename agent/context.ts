import { toolsFor } from "@/agent/tools";
import { domains } from "@/shared/domains";
import { features } from "@/config/features";
import { householdPeople, personOf, type Person, type Session } from "@/server/people";
import { database } from "@/server/platform/database";
import { featuresFor, hasAccess } from "@/server/permissions/guard";
import { SignedOut } from "@/server/permissions/refusals";
import { myModules } from "@/server/programs";
import type { CheckWith } from "@/server/programs/check";
import { peopleInChat, type ChatWith } from "@/server/family";
import { safetyFor } from "@/server/safety";
import { myLists } from "@/server/records/lists";
import { creationActions } from "@/server/records/creations";
import { myMoneyBooks } from "@/server/records/expenses";
import { remembered } from "@/server/records/memory";
import { myStories } from "@/server/records/stories";
import { myTaskLists } from "@/server/records/tasks";
import { myTrackers } from "@/server/records/trackers";
import type { CreationKind } from "@/shared/creations";

const names = async (session: Session, kind: CreationKind) =>
  (await creationActions[kind].list(session, {})).map(({ id, name }) => ({ id, name }));

/** Everything one request may use, gathered as the person asking. */
export async function gather(session: Session, chat: ChatWith | null = null) {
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
  const family = {
    today: new Intl.DateTimeFormat("en-CA", { timeZone: person.household.timeZone }).format(new Date()),
    currency: person.household.currency,
    asking: { id: person.id, name: person.name, role: person.role },
    people: everyone.filter((each) => each.id !== person.id),
    lists: has("lists") ? await myLists(session, {}) : [],
    trackers: has("trackers") ? await myTrackers(session, {}) : [],
    modules,
    task_lists: has("tasks") ? await myTaskLists(session, {}) : [],
    money_books: has("expenses") ? await myMoneyBooks(session, {}) : [],
    // Names only. What is inside is loaded by the screen, or looked up when a request needs it.
    characters: has("characters") ? await names(session, "character") : [],
    worlds: has("characters") ? await names(session, "world") : [],
    stories: has("stories") ? (await myStories(session, {})).map(({ id, title, kind }) => ({ id, title, kind })) : [],
    remembered: (await remembered(session, {})).map(({ text, forEveryone }) => ({ text, forEveryone })),
  };
  if (chat) {
    // Only what everyone in the chat may already see, so it can't tell them something one person knows.
    const ids = await peopleInChat(session, { chat });
    const others = everyone.filter((each) => ids.includes(each.id) && each.id !== person.id).map((each) => ({ ...person, ...each }));
    const shared = async <T extends { id: string }>(rows: T[]) => {
      const seen = await Promise.all(rows.map(async (row) => (await Promise.all(others.map((other) => hasAccess(db, other, row.id, "see")))).every(Boolean)));
      return rows.filter((_, index) => seen[index]);
    };
    family.people = family.people.filter((each) => ids.includes(each.id));
    family.lists = await shared(family.lists);
    family.trackers = await shared(family.trackers);
    family.modules = await shared(family.modules);
    family.task_lists = await shared(family.task_lists);
    family.money_books = await shared(family.money_books);
    family.characters = await shared(family.characters);
    family.worlds = await shared(family.worlds);
    family.stories = await shared(family.stories);
    family.remembered = family.remembered.filter((each) => each.forEveryone);
  }
  return {
    person,
    /** What to keep away from a child. Null for anyone else. */
    safety: await safetyFor(db, person),
    /** Who a child could talk to. */
    grownUps: everyone.filter((each) => each.role !== "child" && each.id !== person.id).map(({ id, name }) => ({ id, name })),
    screenTools,
    agentTools,
    /** What this person's requests can use, without a word about anything private to others. */
    features: (await featuresFor(db, person))
      .filter((each) => each.answer !== "off" && each.group !== "core")
      .map(({ id, name }) => ({ id, about: domains[id]?.about ?? name })),
    family,
  };
}

/** What the checker needs. Asked for again at the end, because a request may have made new things. */
export const hiddenFrom = (person: Person) =>
  features
    .filter((feature) => feature.onlyFor && !feature.onlyFor.includes(person.role))
    .flatMap((feature) => [feature.name, ...(feature.privateWords ?? [])]);

export async function checksFor(session: Session, screenTools: CheckWith["tools"]): Promise<CheckWith> {
  const db = await database();
  const person = await personOf(db, session);
  if (!person) throw new SignedOut();
  const here = new Set((await householdPeople(db, person.household.id)).map((each) => each.id));
  const trackers = screenTools.some((tool) => tool.feature === "trackers") ? await myTrackers(session, {}) : [];
  return {
    tools: screenTools,
    // A screen can name someone at home too, such as the page two people share.
    mayUse: async (id) => here.has(id) || hasAccess(db, person, id, "see"),
    trackerFields: new Map(trackers.map(({ id, fields }) => [id, fields.map((field) => field.key)])),
    hiddenWords: hiddenFrom(person),
  };
}
