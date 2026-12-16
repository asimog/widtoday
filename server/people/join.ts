import { randomBytes } from "node:crypto";
import { and, eq, gt, isNull, ne } from "drizzle-orm";
import { limits } from "@/config/limits";
import type { Database } from "@/server/platform/database";
import { record } from "@/server/permissions/activity";
import { createHousehold, hash, signIn } from "./index";
import { households, invitations, people, signIns } from "./tables";

/** Makes a new link code for someone. Any older link that wasn't used stops working. */
export async function newCode(db: Database, personId: string, madeBy: string | null) {
  await cancelLinks(db, personId);
  const code = randomBytes(24).toString("base64url");
  const expiresAt = new Date(Date.now() + limits().linkHours * 60 * 60 * 1000);
  await db.insert(invitations).values({ personId, madeBy, codeHash: hash(code), expiresAt });
  return { code, expiresAt };
}

export async function cancelLinks(db: Database, personId: string) {
  await db
    .update(invitations)
    .set({ expiresAt: new Date() })
    .where(and(eq(invitations.personId, personId), isNull(invitations.usedAt), gt(invitations.expiresAt, new Date())));
}

const stillWorks = (code: string) =>
  and(eq(invitations.codeHash, hash(code)), isNull(invitations.usedAt), gt(invitations.expiresAt, new Date()));

const welcome = () => and(isNull(people.pausedAt), isNull(people.removedAt));

/** Whose link this is, without using it, or null. Looking never uses a link up. */
export async function whoseLink(db: Database, code: string) {
  const [found] = await db
    .select({ name: people.name })
    .from(invitations)
    .innerJoin(people, eq(people.id, invitations.personId))
    .where(and(stillWorks(code), welcome()));
  return found ?? null;
}

/**
 * Uses a link once and signs this device in. Returns null if the link can't be used any more.
 * `replacing` is the sign-in this device already had, which ends.
 */
export async function join(db: Database, code: string, device: string, replacing?: string) {
  return db.transaction(async (tx) => {
    const [used] = await tx
      .update(invitations)
      .set({ usedAt: new Date() })
      .where(stillWorks(code))
      .returning({ personId: invitations.personId });
    if (!used) return null;
    const [person] = await tx
      .select({ id: people.id, householdId: people.householdId })
      .from(people)
      .where(and(eq(people.id, used.personId), welcome()));
    if (!person) return null;

    if (replacing) {
      await tx.update(signIns).set({ endedAt: new Date() }).where(eq(signIns.secretHash, hash(replacing)));
    }
    const signedIn = await signIn(tx, person.id, device);
    // The device that just joined doesn't need telling about itself, and nor does a first device.
    const others = await tx
      .select({ id: signIns.id })
      .from(signIns)
      .where(and(eq(signIns.personId, person.id), ne(signIns.secretHash, hash(signedIn.secret)), isNull(signIns.endedAt)));
    if (!others.length) {
      await tx.update(signIns).set({ toldAt: new Date() }).where(eq(signIns.secretHash, hash(signedIn.secret)));
    }
    await record({ db: tx, person: { id: person.id, household: { id: person.householdId } } }, "joined");
    return signedIn;
  });
}

/**
 * A link for the Owner, for setting up a new install or for an Owner who has lost every device.
 * Only the command on the computer running WidToday calls this.
 */
export async function ownerLink(db: Database, given?: { name: string; currency: string; timeZone: string }) {
  const homes = await db.select({ id: households.id }).from(households).limit(2);
  if (homes.length > 1) throw new Error("This database holds more than one household, so it isn't a family's own install.");
  let [owner] = homes[0]
    ? await db
        .select({ id: people.id, name: people.name })
        .from(people)
        .where(and(eq(people.householdId, homes[0].id), eq(people.role, "owner")))
    : [];
  if (!owner) {
    if (!given) return null;
    const home = await createHousehold(db, {
      name: `${given.name}'s family`,
      currency: given.currency,
      timeZone: given.timeZone,
      people: [{ name: given.name, role: "owner" }],
    });
    owner = home.people[0]!;
  }
  return { name: owner.name, ...(await newCode(db, owner.id, null)) };
}
