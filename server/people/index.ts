import { createHash, randomBytes } from "node:crypto";
import { and, asc, eq, gt, inArray, isNull, lt } from "drizzle-orm";
import { limits } from "@/config/limits";
import type { Database } from "@/server/platform/database";
import { households, people, signIns } from "./tables";

export type Role = (typeof people.$inferSelect)["role"];

export type Person = {
  id: string;
  name: string;
  role: Role;
  household: { id: string; currency: string; timeZone: string; sample: "start" | "copy" | null };
  /** The device is in children's mode. */
  childMode: boolean;
};

/** Proof that a sign-in was checked. It holds an id only, so every use is checked again. */
export type Session = { readonly signInId: string };

export const hash = (secret: string) => createHash("sha256").update(secret).digest("hex");

const stillValid = () =>
  and(isNull(signIns.endedAt), gt(signIns.expiresAt, new Date()), isNull(people.pausedAt), isNull(people.removedAt));

/** Turns a device's secret into a session, or null. */
export async function openSession(db: Database, secret: string | undefined): Promise<Session | null> {
  if (!secret) return null;
  const [found] = await db
    .select({ id: signIns.id })
    .from(signIns)
    .innerJoin(people, eq(people.id, signIns.personId))
    .where(and(eq(signIns.secretHash, hash(secret)), stillValid()));
  if (!found) return null;
  // Once an hour is enough to show when a device was last used.
  const anHourAgo = new Date(Date.now() - 60 * 60 * 1000);
  await db
    .update(signIns)
    .set({ lastUsedAt: new Date() })
    .where(and(eq(signIns.id, found.id), lt(signIns.lastUsedAt, anHourAgo)));
  return { signInId: found.id };
}

/** Who this session belongs to right now, or null if it has ended or they are paused. */
export async function personOf(db: Database, session: Session): Promise<Person | null> {
  const [found] = await db
    .select({
      id: people.id,
      name: people.name,
      role: people.role,
      household: { id: households.id, currency: households.currency, timeZone: households.timeZone, sample: households.sample },
      childMode: signIns.childMode,
    })
    .from(signIns)
    .innerJoin(people, eq(people.id, signIns.personId))
    .innerJoin(households, eq(households.id, people.householdId))
    .where(and(eq(signIns.id, session.signInId), stillValid()));
  return found ?? null;
}

/** Everyone who can be shared with in one household. */
export function householdPeople(db: Database, householdId: string) {
  return db
    .select({ id: people.id, name: people.name, role: people.role })
    .from(people)
    .where(and(eq(people.householdId, householdId), isNull(people.pausedAt), isNull(people.removedAt)))
    .orderBy(asc(people.createdAt));
}

/** The names behind some ids, for showing who did something. */
export async function namesOf(db: Database, ids: string[]) {
  if (!ids.length) return new Map<string, string>();
  const found = await db.select({ id: people.id, name: people.name }).from(people).where(inArray(people.id, ids));
  return new Map(found.map((each) => [each.id, each.name]));
}

/** Makes other transactions for this household wait until this one ends. */
export async function lockHousehold(db: Database, id: string) {
  await db.select({ id: households.id }).from(households).where(eq(households.id, id)).for("update");
}

/**
 * Creates a household with its people. Only setup calls this: it has no signed-in person yet,
 * so it is never offered as a route or a tool.
 */
export async function createHousehold(
  db: Database,
  given: { name: string; currency: string; timeZone: string; people: { name: string; role: Role }[] },
) {
  if (given.people.filter((person) => person.role === "owner").length !== 1) {
    throw new Error("A household has exactly one Owner.");
  }
  return db.transaction(async (tx) => {
    const { people: members, ...household } = given;
    const [created] = await tx.insert(households).values(household).returning({ id: households.id });
    const added = await tx
      .insert(people)
      .values(members.map((member) => ({ ...member, householdId: created!.id })))
      .returning({ id: people.id, name: people.name, role: people.role });
    return { id: created!.id, people: added };
  });
}

/** Signs a person in on a device and returns the secret for its cookie. Only joining calls this. */
export async function signIn(db: Database, personId: string, device: string) {
  const secret = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + limits().signInDays * 24 * 60 * 60 * 1000);
  await db.insert(signIns).values({ personId, device, expiresAt, secretHash: hash(secret) });
  return { secret, expiresAt };
}
