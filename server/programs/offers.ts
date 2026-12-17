import { and, desc, eq, inArray, isNotNull, isNull, ne } from "drizzle-orm";
import { householdPeople, namesOf, type Person } from "@/server/people";
import { EVERYONE, guarded, hasAccess, insteadOf, sharedWith, type Context, type ShareAccess } from "@/server/permissions/guard";
import { NotFound, NotValid } from "@/server/permissions/refusals";
import { reachOf } from "@/server/permissions/sharing";
import { placeOn, shareThing } from "./index";
import { pageOffers, placements, programs } from "./tables";

const feature = "modules";
const runs = (person: Pick<Person, "role">) => person.role === "owner" || person.role === "owner_delegate";

/** Whether someone may put a module on another person's page without asking. */
const needsNoYes = (by: Pick<Person, "role">, of: Pick<Person, "role">) => runs(by) || (by.role === "adult" && of.role === "child");

/** Lets them use it, and puts it on their page. It adds one person to whatever is there now, so no version is needed. */
async function put(given: Context, id: string, to: string, can: ShareAccess, owner: string) {
  const context: Context = { ...given, expectVersion: () => {} };
  if (context.person.id === owner) {
    const now = await reachOf(context, id);
    const before = now.people.find((each) => each.person === to);
    if (!before || before.can !== can) await shareThing.inside(context, { id, everyone: now.everyone, people: [...now.people.filter((each) => each !== before), { person: to, can }] });
  }
  await placeOn(context, id, to, owner);
}

/** Who this person could put a module on the page of, and whether each would be asked first. */
export const pagesToOffer = guarded(
  { name: "see_pages", feature, kind: "read", touches: async (input: { id: string }) => ({ id: input.id, access: "own" }) },
  async (context, { id }) => {
    const { db, person } = context;
    const people = (await householdPeople(db, person.household.id)).filter((each) => each.id !== person.id);
    const there = await db.select({ of: placements.pageOf }).from(placements).where(eq(placements.moduleId, id));
    const waiting = await db.select({ of: pageOffers.pageOf }).from(pageOffers).where(and(eq(pageOffers.moduleId, id), isNull(pageOffers.answer)));
    const reach = new Set(await sharedWith(context, id));
    return people.map((each) => ({
      id: each.id,
      name: each.name,
      asks: !needsNoYes(person, each),
      // On their page and still theirs to open. Someone it was taken back from can be given it again.
      state: there.some((one) => one.of === each.id) && reach.has(each.id) ? ("there" as const) : waiting.some((one) => one.of === each.id) ? ("asked" as const) : ("free" as const),
    }));
  },
);

/**
 * Puts a module on someone else's page, or asks first. An adult is asked about their own page. For a
 * child's page, the people who run the household are.
 */
export const offerForPage = guarded(
  { name: "offer_for_page", feature, kind: "save", touches: async (input: { id: string; person: string; can: ShareAccess }) => ({ id: input.id, access: "own" }) },
  async (context, { id, person: to, can }) => {
    const { db, person } = context;
    if (to === EVERYONE || to === person.id) throw new NotFound();
    const target = (await householdPeople(db, person.household.id)).find((each) => each.id === to);
    const [module] = await db.select({ kind: programs.kind }).from(programs).where(eq(programs.id, id));
    if (!target || module?.kind !== "module") throw new NotFound();
    if (needsNoYes(person, target)) {
      await put(context, id, to, can, person.id);
      return { asked: false };
    }
    const [made] = await db.insert(pageOffers).values({ moduleId: id, pageOf: to, by: person.id, can }).onConflictDoNothing().returning({ id: pageOffers.id });
    if (!made) throw new NotValid(`${target.name}'s page was already asked about. It's waiting for an answer.`);
    return { asked: true };
  },
);

/** Offers this person can answer: for their own page, and for children's if they run the household. */
async function mine({ db, person }: Context) {
  const here = await householdPeople(db, person.household.id);
  const pages = [...(person.role === "child" ? [] : [person.id]), ...(runs(person) ? here.filter((each) => each.role === "child").map((each) => each.id) : [])];
  return and(inArray(pageOffers.pageOf, pages), isNull(pageOffers.answer), ne(pageOffers.by, person.id));
}

export const offersToAnswer = guarded({ name: "see_offers", feature: "household", kind: "read" }, async (context) => {
  const { db, person } = context;
  if (person.role === "child") return [];
  const found = await db
    .select({ offer: pageOffers, title: programs.title })
    .from(pageOffers)
    .innerJoin(programs, eq(programs.id, pageOffers.moduleId))
    .where(await mine(context))
    .orderBy(pageOffers.createdAt);
  const names = await namesOf(db, found.flatMap(({ offer }) => [offer.by, offer.pageOf]));
  return found.map(({ offer, title }) => ({ id: offer.id, who: names.get(offer.by) ?? "", title, page: offer.pageOf === person.id ? null : (names.get(offer.pageOf) ?? "") }));
});

export const answerOffer = guarded(
  { name: "answer_offer", feature: "household", kind: "save" },
  async (context, { id, yes, note }: { id: string; yes: boolean; note?: string | null }) => {
    const { db, person } = context;
    if (person.role === "child") throw new NotFound();
    const [offer] = await db.select().from(pageOffers).where(and(eq(pageOffers.id, id), await mine(context))).for("update");
    if (!offer) throw new NotFound();
    await db.update(pageOffers).set({ answer: yes ? "yes" : "no", answeredBy: person.id, note: note?.trim() || null }).where(eq(pageOffers.id, id));
    if (yes) {
      const giver = (await householdPeople(db, person.household.id)).find((each) => each.id === offer.by);
      if (!giver) throw new NotValid("They aren't part of this home any more.");
      // Sharing it is the giver's own doing, agreed to here, so it happens as them and only for this.
      const asGiver = insteadOf(context, { ...person, ...giver, childMode: false });
      if (!(await hasAccess(db, asGiver.person, offer.moduleId, "own"))) throw new NotValid(`${giver.name} has put this away, so it can't be added.`);
      await put(asGiver, offer.moduleId, offer.pageOf, offer.can, giver.id);
    }
    return { id };
  },
);

/** Answers to what this person offered that they haven't seen, and what is still waiting. */
export const myOffers = guarded({ name: "see_my_offers", feature: "household", kind: "read" }, async ({ db, person }) => {
  const found = await db
    .select({ offer: pageOffers, title: programs.title })
    .from(pageOffers)
    .innerJoin(programs, eq(programs.id, pageOffers.moduleId))
    .where(and(eq(pageOffers.by, person.id), isNull(pageOffers.seenAt)))
    .orderBy(desc(pageOffers.createdAt));
  const names = await namesOf(db, found.flatMap(({ offer }) => [offer.pageOf, offer.answeredBy ?? []].flat()));
  return found.map(({ offer, title }) => ({ id: offer.id, title, page: names.get(offer.pageOf) ?? "", answer: offer.answer, note: offer.note, by: offer.answeredBy ? (names.get(offer.answeredBy) ?? null) : null }));
});

export const seenOffer = guarded({ name: "seen_offer", feature: "household", kind: "save" }, async ({ db, person }, { id }: { id: string }) => {
  const [seen] = await db
    .update(pageOffers)
    .set({ seenAt: new Date() })
    .where(and(eq(pageOffers.id, id), eq(pageOffers.by, person.id), isNotNull(pageOffers.answer)))
    .returning({ id: pageOffers.id });
  if (!seen) throw new NotFound();
  return seen;
});
