import { and, desc, eq, inArray, isNull } from "drizzle-orm";
import { limits } from "@/config/limits";
import { namesOf } from "@/server/people";
import { announce } from "@/server/platform/live";
import { guarded, type Context } from "@/server/permissions/guard";
import { NotFound, NotValid } from "@/server/permissions/refusals";
import { reachOf } from "@/server/permissions/sharing";
import { things } from "@/server/permissions/things";
import { shareThing } from "@/server/programs";
import { titlesOf } from "@/server/search/entries";
import { storybook } from "./tables";

/**
 * The shelf where the family's favourites stand together. Anyone can offer something to it. Its maker
 * agrees first, because standing there means everyone at home can open it.
 */
const feature = "family";
const STANDS = ["story", "module", "app"];

const ownerOf = async ({ db }: Pick<Context, "db">, id: string) => (await db.select().from(things).where(eq(things.id, id)))[0];

/** On the shelf means everyone can see it. What it shows, such as its photos, follows. */
async function stand(context: Context, id: string) {
  const now = await reachOf(context, id);
  if (!now.everyone) await shareThing.inside({ ...context, expectVersion: () => {} }, { id, people: now.people, everyone: "see" });
  announce(context.person.household.id, "shared");
}

export const offerToStorybook = guarded(
  { name: "offer_to_storybook", feature, kind: "save", touches: async (input: { id: string }) => ({ id: input.id, access: "see" }) },
  async (context, { id }) => {
    const { db, person } = context;
    const thing = await ownerOf(context, id);
    if (!thing || !STANDS.includes(thing.kind)) throw new NotFound();
    const mine = thing.ownerId === person.id;
    const [before] = await db.select().from(storybook).where(eq(storybook.thingId, id));
    if (before?.answer === "yes") throw new NotValid("It's already in the Family Storybook.");
    if (before && !mine) throw new NotValid(before.answer ? "The person who made it would rather keep it off the shelf." : "It was already offered. It's waiting for the person who made it.");
    const values = { thingId: id, offeredBy: person.id, answer: mine ? ("yes" as const) : null, at: new Date() };
    await db.insert(storybook).values(values).onConflictDoUpdate({ target: storybook.thingId, set: values });
    if (mine) await stand(context, id);
    return { id, waiting: !mine };
  },
);

/** This person's own things that someone would like to see on the shelf. */
export const storybookToAnswer = guarded({ name: "see_storybook_offers", feature: "household", kind: "read" }, async (context) => {
  const { db, person } = context;
  const found = await db
    .select({ id: storybook.thingId, by: storybook.offeredBy })
    .from(storybook)
    .innerJoin(things, eq(things.id, storybook.thingId))
    .where(and(eq(things.ownerId, person.id), isNull(storybook.answer), isNull(things.deletedAt)));
  const [names, titles] = [await namesOf(db, found.map((each) => each.by)), await titlesOf(context, found.map((each) => each.id))];
  return found.map((each) => ({ id: each.id, who: names.get(each.by) ?? "", title: titles.get(each.id)?.title ?? "" }));
});

export const answerStorybook = guarded(
  { name: "answer_storybook", feature: "household", kind: "save", touches: async (input: { id: string; yes: boolean }) => ({ id: input.id, access: "own" }) },
  async (context, { id, yes }) => {
    const [found] = await context.db.update(storybook).set({ answer: yes ? "yes" : "no", at: new Date() }).where(and(eq(storybook.thingId, id), isNull(storybook.answer))).returning();
    if (!found) throw new NotFound();
    if (yes) await stand(context, id);
    return { id };
  },
);

/** Takes something off the shelf. Its maker can, and so can the people who run the home. It stays shared as it is. */
export const leaveStorybook = guarded(
  { name: "leave_storybook", feature: "household", kind: "save", touches: async (input: { id: string }) => ({ id: input.id, access: "see" }) },
  async (context, { id }) => {
    const thing = await ownerOf(context, id);
    const { role } = context.person;
    if (thing?.ownerId !== context.person.id && role !== "owner" && role !== "owner_delegate") throw new NotFound();
    await context.db.delete(storybook).where(eq(storybook.thingId, id));
    return { id };
  },
);

export const familyStorybook = guarded({ name: "see_storybook", feature, kind: "read" }, async (context) => {
  const { db, mayUse } = context;
  const found = await db
    .select({ id: storybook.thingId, owner: things.ownerId })
    .from(storybook)
    .innerJoin(things, eq(things.id, storybook.thingId))
    .where(and(eq(storybook.answer, "yes"), mayUse(storybook.thingId, "see"), inArray(things.kind, STANDS)))
    .orderBy(desc(storybook.at))
    .limit(limits().itemsPerPage);
  const [names, titles] = [await namesOf(db, found.map((each) => each.owner)), await titlesOf(context, found.map((each) => each.id))];
  return found.map((each) => ({ id: each.id, kind: titles.get(each.id)?.kind ?? "", title: titles.get(each.id)?.title ?? "", by: names.get(each.owner) ?? "" }));
});

/** Where something stands with the shelf, for its own screen. */
export const onStorybook = guarded(
  { name: "see_on_storybook", feature: "household", kind: "read", touches: async (input: { id: string }) => ({ id: input.id, access: "see" }) },
  async (context, { id }) => {
    const [found] = await context.db.select().from(storybook).where(eq(storybook.thingId, id));
    const mine = (await ownerOf(context, id))?.ownerId === context.person.id;
    const state = !found || (found.answer === "no" && mine) ? ("free" as const) : found.answer === "yes" ? ("there" as const) : found.answer === "no" ? ("kept_off" as const) : ("waiting" as const);
    return { state, mayTakeOff: state === "there" && (mine || context.person.role === "owner" || context.person.role === "owner_delegate") };
  },
);
