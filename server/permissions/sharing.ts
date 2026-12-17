import { and, eq, gt, isNotNull, isNull, sql } from "drizzle-orm";
import { limits } from "@/config/limits";
import { householdPeople } from "@/server/people";
import { record } from "./activity";
import { EVERYONE, guarded, type Context, type ShareAccess } from "./guard";
import { NotFound } from "./refusals";
import { shares, things } from "./tables";

/** `person` is someone's id, or "everyone" for the whole household. */
export type Share = { person: string; can: ShareAccess };

const own = async (input: { id: string }) => ({ id: input.id, access: "own" as const });

/** Who a thing is shared with. Only its owner can ask. */
export const sharingOf = guarded(
  { name: "see_sharing", feature: "household", kind: "read", touches: own },
  async ({ db }, { id }) => {
    const [thing] = await db.select().from(things).where(eq(things.id, id));
    const people = await db.select({ person: shares.personId, can: shares.access }).from(shares).where(eq(shares.thingId, id));
    return { people, everyone: thing!.everyone, version: thing!.sharingVersion };
  },
);

/**
 * Says who a thing is shared with, replacing what was there. It takes effect at once, on screens
 * already open too. It never changes how the thing looks or where anyone is in it.
 */
export const setSharing = guarded(
  { name: "set_sharing", feature: "household", kind: "save", touches: own },
  async (context, input: { id: string; people: Share[]; everyone: ShareAccess | null }) => {
    const { db, person, expectVersion } = context;
    const [thing] = await db.select().from(things).where(eq(things.id, input.id)).for("update");
    expectVersion(input.id, thing!.sharingVersion);

    const known = new Set((await householdPeople(db, person.household.id)).map((each) => each.id));
    const wanted = new Map(input.people.filter((each) => each.person !== person.id).map((each) => [each.person, each.can]));
    const everyone = wanted.get(EVERYONE) ?? input.everyone;
    wanted.delete(EVERYONE);
    if ([...wanted.keys()].some((id) => !known.has(id))) throw new NotFound();

    const before = new Set(
      (await db.select({ person: shares.personId }).from(shares).where(eq(shares.thingId, input.id))).map((each) => each.person),
    );
    await db.delete(shares).where(eq(shares.thingId, input.id));
    if (wanted.size) {
      await db
        .insert(shares)
        .values([...wanted].map(([personId, access]) => ({ thingId: input.id, personId, access, sharedBy: person.id })));
    }
    const version = thing!.sharingVersion + 1;
    await db.update(things).set({ everyone, sharingVersion: version }).where(eq(things.id, input.id));
    for (const id of wanted.keys()) {
      if (!before.has(id)) await record(context, "shared", { kind: thing!.kind, thingId: input.id, personId: id });
    }
    if (everyone && !thing!.everyone) await record(context, "shared", { kind: thing!.kind, thingId: input.id });
    return { id: input.id, version };
  },
);

type Reach = { people: Share[]; everyone: ShareAccess | null };
const rank = { see: 1, add: 2, change: 3 } as const;

/** Who a thing reaches now. For the parts that keep what is inside it in step. */
export async function reachOf({ db }: Pick<Context, "db">, id: string): Promise<Reach> {
  const [thing] = await db.select({ everyone: things.everyone }).from(things).where(eq(things.id, id));
  return { everyone: thing?.everyone ?? null, people: await db.select({ person: shares.personId, can: shares.access }).from(shares).where(eq(shares.thingId, id)) };
}

/**
 * Sharing a list's screen is sharing the list, or the other person would see an empty box. So what a
 * thing shows follows who that thing reaches: people who were added get in, and people who were taken
 * off are let out, unless something else still shows it to them. Only this person's own records move.
 */
export async function followSharing(context: Context, inside: { id: string; alsoShownBy: string[] }[], before: Reach, after: Reach) {
  const { db, person } = context;
  for (const { id, alsoShownBy } of inside) {
    const [thing] = await db.select().from(things).where(and(eq(things.id, id), eq(things.ownerId, person.id), isNull(things.deletedAt))).for("update");
    if (!thing) continue;
    const others = await Promise.all(alsoShownBy.map((each) => reachOf(context, each)));
    for (const { person: to, can } of after.people) {
      const was = before.people.find((each) => each.person === to);
      if (was?.can === can) continue;
      const [now] = await db.select().from(shares).where(and(eq(shares.thingId, id), eq(shares.personId, to)));
      if (!now) {
        await db.insert(shares).values({ thingId: id, personId: to, access: can, sharedBy: person.id });
        await record(context, "shared", { kind: thing.kind, thingId: id, personId: to });
      } else if (rank[can] > rank[now.access] || was) await db.update(shares).set({ access: can }).where(and(eq(shares.thingId, id), eq(shares.personId, to)));
    }
    for (const { person: from } of before.people) {
      if (after.people.some((each) => each.person === from) || others.some((each) => each.people.some((one) => one.person === from))) continue;
      await db.delete(shares).where(and(eq(shares.thingId, id), eq(shares.personId, from)));
    }
    if (before.everyone !== after.everyone) {
      const wanted = after.everyone ?? others.find((each) => each.everyone)?.everyone ?? null;
      if (wanted && !thing.everyone) await record(context, "shared", { kind: thing.kind, thingId: id });
      if (!(wanted && thing.everyone && !before.everyone && rank[thing.everyone] >= rank[wanted])) await db.update(things).set({ everyone: wanted }).where(eq(things.id, id));
    }
    await db.update(things).set({ sharingVersion: thing.sharingVersion + 1 }).where(eq(things.id, id));
  }
}

/** Puts something away. It can be brought back for as long as the household has chosen. */
export const putAway = guarded(
  { name: "put_away", feature: "household", kind: "save", touches: own },
  async (context, { id }) => {
    const [thing] = await context.db.update(things).set({ deletedAt: new Date() }).where(eq(things.id, id)).returning();
    await record(context, "put_away", { kind: thing!.kind, thingId: id });
    return { id };
  },
);

const stillKept = () => gt(things.deletedAt, sql`now() - make_interval(days => ${limits().daysToKeepDeleted})`);

export const bringBack = guarded(
  { name: "bring_back", feature: "household", kind: "save" },
  async (context, input: { id: string }) => {
    const { db, person } = context;
    const [thing] = await db
      .update(things)
      .set({ deletedAt: null })
      .where(and(eq(things.id, input.id), eq(things.ownerId, person.id), isNotNull(things.deletedAt), stillKept()))
      .returning();
    if (!thing) throw new NotFound();
    await record(context, "brought_back", { kind: thing.kind, thingId: thing.id });
    return { id: thing.id };
  },
);

/** What the person asking put away and could still bring back. */
export const awayThings = guarded({ name: "see_away", feature: "household", kind: "read" }, ({ db, person }) =>
  db
    .select({ id: things.id, kind: things.kind, since: things.deletedAt })
    .from(things)
    .where(and(eq(things.ownerId, person.id), isNotNull(things.deletedAt), stillKept()))
    .limit(limits().itemsPerPage),
);

/** Used by other parts to check that something hasn't been put away. */
export const notAway = () => isNull(things.deletedAt);
