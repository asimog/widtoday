import { toolNamesToOpen } from "@/agent/tools";
import { mayUseStudio } from "@/server/made";
import { householdPeople, personOf, type Session } from "@/server/people";
import { storybookToAnswer } from "@/server/family";
import { homeIsReady, toTidy } from "@/server/programs/starts";
import { todayIn } from "@/shared/days";
import { ideaFor } from "@/shared/suggestions";
import { database } from "@/server/platform/database";
import { newDevices } from "@/server/people/manage";
import { myAsks, waitingForYes } from "@/server/permissions/approvals";
import { featuresFor } from "@/server/permissions/guard";
import { SignedOut } from "@/server/permissions/refusals";
import { myApps, myHome } from "@/server/programs";
import { myOffers, offersToAnswer } from "@/server/programs/offers";
import { creationActions } from "@/server/records/creations";
import { cards } from "@/shared/experiences";
import type { Look } from "@/shared/looks";
import type { HomeView, Role } from "@/shared/programs";
import { lookFrom } from "@/components/art/doodle/people";
import { seeded } from "@/shared/seed";

/** People the family has drawn, by name, so they look the same in every story. */
export async function drawnLooks(session: Session, may = true): Promise<Record<string, Look>> {
  if (!may) return {};
  const found = (await creationActions.character.list(session, {})) as unknown as { name: string; drawn?: Look }[];
  return Object.fromEntries(found.flatMap(({ name, drawn }) => (drawn ? [[name.trim().toLowerCase(), drawn]] : [])));
}

const AGE: Partial<Record<Role, Look["age"]>> = { child: "child", grandparent: "elder" };
/** Until someone draws them, people look the age they are, and the same on every screen. */
const startingLooks = (here: { name: string; role: Role }[]) =>
  Object.fromEntries(here.map(({ name, role }) => [name.trim().toLowerCase(), lookFrom(name, seeded, AGE[role] ?? "adult")]));

/** Opening a home never calls the AI. It shows what was saved. */
export async function homeView(session: Session): Promise<HomeView> {
  const db = await database();
  const person = await personOf(db, session);
  if (!person) throw new SignedOut();
  const runsHousehold = person.role === "owner" || person.role === "owner_delegate";
  const mine = await featuresFor(db, person);
  const here = await householdPeople(db, person.household.id);
  const on = new Set(mine.filter((each) => each.answer !== "off").map((each) => each.id));
  const memories = on.has("memories") ? await creationActions.memory.list(session, {}) : [];
  return {
    started: await homeIsReady(session, {}),
    alone: person.role === "owner" && here.length === 1,
    tryAsking: on.has("modules") ? ideaFor({ role: person.role, features: on, day: todayIn(person.household.timeZone), person: person.id, memories: memories.map((each) => each.name) }) : null,
    unused: await toTidy(session, {}),
    forStorybook: await storybookToAnswer(session, {}),
    ...(await myHome(session, {})),
    person: { id: person.id, name: person.name, currency: person.household.currency, role: person.role },
    others: here.filter((each) => each.id !== person.id),
    features: [...on],
    cards: cards.filter((card) => mine.some((each) => each.id === card.feature && each.answer !== "off")).map((card) => card.id),
    photos: Object.fromEntries(here.flatMap(({ name, photo }) => (photo ? [[name.trim().toLowerCase(), photo]] : []))),
    looks: { ...startingLooks(here), ...(await drawnLooks(session, mine.some((each) => each.id === "characters"))) },
    studio: { pictures: await mayUseStudio(db, person, "picture"), narration: await mayUseStudio(db, person, "narration") },
    childMode: person.childMode,
    tools: await toolNamesToOpen(db, person),
    mayMake: mine.some((each) => each.id === "modules" && each.answer !== "off"),
    toAnswer: runsHousehold ? await waitingForYes(session, {}) : [],
    asked: await myAsks(session, {}),
    offers: await offersToAnswer(session, {}),
    offered: await myOffers(session, {}),
    apps: await myApps(session, {}),
    newDevices: await newDevices(session, {}),
  };
}
