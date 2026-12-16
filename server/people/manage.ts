import { and, asc, desc, eq, gt, inArray, isNull, ne } from "drizzle-orm";
import { record } from "@/server/permissions/activity";
import { guarded, type Context } from "@/server/permissions/guard";
import { NotFound, NotValid } from "@/server/permissions/refusals";
import { householdPeople, lockHousehold, type Role } from "./index";
import { cancelLinks, newCode } from "./join";
import { people, signIns } from "./tables";

const feature = "household";
export const RUNS_HOUSEHOLD = ["owner", "owner_delegate"] as const satisfies readonly Role[];
const runs = (role: Role) => role === "owner" || role === "owner_delegate";

export type Standing = "here" | "paused" | "removed";

async function member({ db, person }: Context, id: string) {
  const [found] = await db
    .select()
    .from(people)
    .where(and(eq(people.id, id), eq(people.householdId, person.household.id)));
  if (!found) throw new NotFound();
  return found;
}

/** Everyone in the household, for the people who run it. Nothing private about anyone. */
export const everyone = guarded(
  { name: "see_people", feature, kind: "read", roles: RUNS_HOUSEHOLD },
  async ({ db, person }) => {
    const found = await db
      .select({
        id: people.id,
        name: people.name,
        role: people.role,
        pausedAt: people.pausedAt,
        removedAt: people.removedAt,
      })
      .from(people)
      .where(eq(people.householdId, person.household.id))
      .orderBy(asc(people.createdAt), asc(people.name));
    const signedIn = await db
      .selectDistinct({ id: signIns.personId })
      .from(signIns)
      .where(inArray(signIns.personId, found.map((each) => each.id)));
    const joined = new Set(signedIn.map((each) => each.id));
    return found.map(({ pausedAt, removedAt, ...each }) => ({
      ...each,
      joined: joined.has(each.id),
      me: each.id === person.id,
      standing: (removedAt ? "removed" : pausedAt ? "paused" : "here") as Standing,
    }));
  },
);

/** The names of the people in the household, for choosing someone. Everyone may see these. */
export const listHousehold = guarded({ name: "see_names", feature, kind: "read" }, async ({ db, person }) =>
  (await householdPeople(db, person.household.id)).map(({ id, name }) => ({ id, name, me: id === person.id })),
);

/** Adds someone and makes their link. */
export const addPerson = guarded(
  { name: "add_person", feature, kind: "save", roles: RUNS_HOUSEHOLD },
  async (context, input: { name: string; role: Exclude<Role, "owner"> }) => {
    const { db, person } = context;
    const name = input.name.trim();
    if (!name) throw new NotValid("Type their name first.");
    if (input.role === "owner_delegate") {
      // One at a time, so two can't be added at once.
      await lockHousehold(db, person.household.id);
      const [already] = await db
        .select({ name: people.name })
        .from(people)
        .where(and(eq(people.householdId, person.household.id), eq(people.role, "owner_delegate"), isNull(people.removedAt)));
      if (already) throw new NotValid(`${already.name} already helps run the household.`);
    }
    const [added] = await db
      .insert(people)
      .values({ householdId: person.household.id, name, role: input.role })
      .returning({ id: people.id });
    await record(context, "invited", { personId: added!.id });
    return { id: added!.id, ...(await newCode(db, added!.id, person.id)) };
  },
);

/**
 * A new link for someone who is here. Anyone can make one for themselves, for another device.
 * The people who run the household can make one for others, but never for the Owner: that would let
 * them come in as the Owner.
 */
export const makeLink = guarded(
  { name: "make_link", feature, kind: "save" },
  async (context, input: { person: string }) => {
    const { db, person } = context;
    const target = await member(context, input.person);
    const own = target.id === person.id;
    if (!own && (!runs(person.role) || target.role === "owner")) throw new NotFound();
    if (target.removedAt || target.pausedAt) throw new NotValid(`Let ${target.name} back in first.`);
    if (!own) await record(context, "invited", { personId: target.id });
    return newCode(db, target.id, person.id);
  },
);

/** Pauses, removes or welcomes someone back. What they made is kept. Nobody can do this to the Owner. */
export const setStanding = guarded(
  { name: "set_standing", feature, kind: "save", roles: RUNS_HOUSEHOLD },
  async (context, input: { person: string; standing: Standing }) => {
    const { db, person } = context;
    const target = await member(context, input.person);
    if (target.role === "owner" || target.id === person.id) throw new NotFound();
    const now = new Date();
    await db
      .update(people)
      .set({
        pausedAt: input.standing === "paused" ? now : null,
        removedAt: input.standing === "removed" ? now : null,
      })
      .where(eq(people.id, target.id));
    if (input.standing !== "here") {
      await db.update(signIns).set({ endedAt: now }).where(and(eq(signIns.personId, target.id), isNull(signIns.endedAt)));
      await cancelLinks(db, target.id);
    }
    const done = { here: "welcomed_back", paused: "paused", removed: "removed" } as const;
    await record(context, done[input.standing], { personId: target.id });
    return { id: target.id };
  },
);

const active = (personId: string) =>
  and(eq(signIns.personId, personId), isNull(signIns.endedAt), gt(signIns.expiresAt, new Date()));

/** Where the person asking is signed in. Nobody can see anyone else's. */
export const myDevices = guarded({ name: "see_devices", feature, kind: "read" }, async ({ db, person, signInId }) => {
  const found = await db
    .select({
      id: signIns.id,
      device: signIns.device,
      since: signIns.createdAt,
      lastUsed: signIns.lastUsedAt,
    })
    .from(signIns)
    .where(active(person.id))
    .orderBy(desc(signIns.lastUsedAt));
  return found.map((each) => ({ ...each, thisOne: each.id === signInId }));
});

export const signOutDevice = guarded(
  { name: "sign_out_device", feature, kind: "save" },
  async (context, input: { id: string }) => {
    const { db, person } = context;
    const [ended] = await db
      .update(signIns)
      .set({ endedAt: new Date() })
      .where(and(eq(signIns.id, input.id), active(person.id)))
      .returning({ id: signIns.id });
    if (!ended) throw new NotFound();
    await record(context, "signed_out_device");
    return ended;
  },
);

const newOnes = (personId: string, signInId: string) =>
  and(active(personId), isNull(signIns.toldAt), ne(signIns.id, signInId));

/**
 * Devices that came in since the person last looked. Someone else can make a link for them, so they
 * are always told when one is used.
 */
export const newDevices = guarded({ name: "see_new_devices", feature, kind: "read" }, ({ db, person, signInId }) =>
  db.select({ id: signIns.id, device: signIns.device }).from(signIns).where(newOnes(person.id, signInId)),
);

export const knowNewDevices = guarded(
  { name: "know_new_devices", feature, kind: "save" },
  async ({ db, person, signInId }) => {
    await db.update(signIns).set({ toldAt: new Date() }).where(newOnes(person.id, signInId));
    return {};
  },
);
