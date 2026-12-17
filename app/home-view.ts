import { toolNamesToOpen } from "@/agent/tools";
import { mayUseStudio } from "@/server/made";
import { personOf, type Session } from "@/server/people";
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
import type { HomeView } from "@/shared/programs";

/** People the family has drawn, by name, so they look the same in every story. */
export async function drawnLooks(session: Session, may = true): Promise<Record<string, Look>> {
  if (!may) return {};
  const found = (await creationActions.character.list(session, {})) as unknown as { name: string; drawn?: Look }[];
  return Object.fromEntries(found.flatMap(({ name, drawn }) => (drawn ? [[name.trim().toLowerCase(), drawn]] : [])));
}

/** Opening a home never calls the AI. It shows what was saved. */
export async function homeView(session: Session): Promise<HomeView> {
  const db = await database();
  const person = await personOf(db, session);
  if (!person) throw new SignedOut();
  const runsHousehold = person.role === "owner" || person.role === "owner_delegate";
  const mine = await featuresFor(db, person);
  return {
    ...(await myHome(session, {})),
    person: { id: person.id, name: person.name, currency: person.household.currency, role: person.role },
    cards: cards.filter((card) => mine.some((each) => each.id === card.feature && each.answer !== "off")).map((card) => card.id),
    looks: await drawnLooks(session, mine.some((each) => each.id === "characters")),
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
