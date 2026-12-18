import { randomBytes, scrypt as scryptCallback, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { and, eq, isNull, ne, sql } from "drizzle-orm";
import { env } from "@/config/env";
import type { Database } from "@/server/platform/database";
import { record } from "@/server/permissions/activity";
import { guarded } from "@/server/permissions/guard";
import { NotValid } from "@/server/permissions/refusals";
import { createHousehold, signIn } from "./index";
import { households, people } from "./tables";

const scrypt = promisify(scryptCallback) as (password: string, salt: Buffer, length: number) => Promise<Buffer>;
const LENGTH = 64;

/** A username is what someone types, so it is kept in small letters and compared that way. */
export const usernameOf = (given: string) => given.trim().toLowerCase();
const USERNAME = /^[a-z0-9][a-z0-9._-]{2,31}$/;

export function checkLogin(username: string, password: string) {
  if (!USERNAME.test(usernameOf(username))) throw new NotValid("A username is 3 to 32 letters or numbers, with no spaces.");
  if (password.length < 8) throw new NotValid("A password needs at least 8 characters.");
  if (password.length > 200) throw new NotValid("That password is too long.");
}

export async function hashPassword(password: string) {
  const salt = randomBytes(16);
  return `scrypt$${salt.toString("base64")}$${(await scrypt(password, salt, LENGTH)).toString("base64")}`;
}

export async function passwordMatches(password: string, stored: string) {
  const [kind, salt, expected] = stored.split("$");
  if (kind !== "scrypt" || !salt || !expected) return false;
  const given = await scrypt(password, Buffer.from(salt, "base64"), LENGTH);
  const wanted = Buffer.from(expected, "base64");
  return given.length === wanted.length && timingSafeEqual(given, wanted);
}

/** A fresh install has no home yet. Only then can someone set one up from the front door. */
export async function needsSetUp(db: Database) {
  const [found] = await db.select({ id: households.id }).from(households).limit(1);
  return !found;
}

/** The front door asks for the setup key only when the install has one. */
export const setUpNeedsKey = () => env().setupKey !== null;

/**
 * Sets up a new install: the home, its Owner with a username and password, and this device signed in.
 * Refused once any home exists, so nobody can take over an install that is already set up.
 */
export async function setUpHome(
  db: Database,
  given: { name: string; username: string; password: string; currency: string; timeZone: string; key?: string },
  device: string,
) {
  const name = given.name.trim();
  if (!name || name.length > 60) throw new NotValid("Write your name, in up to 60 letters.");
  checkLogin(given.username, given.password);
  const { setupKey } = env();
  if (setupKey !== null && given.key !== setupKey) throw new NotValid("That setup key isn't right.");
  if (!Intl.supportedValuesOf("currency").includes(given.currency)) throw new NotValid("Choose a currency.");
  try {
    new Intl.DateTimeFormat("en", { timeZone: given.timeZone });
  } catch {
    throw new NotValid("Choose a time zone.");
  }
  const passwordHash = await hashPassword(given.password);
  return db.transaction(async (tx) => {
    // Two people at the front door at once: only the first sets it up.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext('widtoday-setup'))`);
    if (!(await needsSetUp(tx))) throw new NotValid("This home is already set up. Sign in instead.");
    const home = await createHousehold(tx, { name: `${name}'s family`, currency: given.currency, timeZone: given.timeZone, people: [{ name, role: "owner" }] });
    const owner = home.people[0]!;
    await tx.update(people).set({ username: usernameOf(given.username), passwordHash }).where(eq(people.id, owner.id));
    const signedIn = await signIn(tx, owner.id, device);
    await record({ db: tx, person: { id: owner.id, household: { id: home.id } } }, "joined");
    return signedIn;
  });
}

/** Failed tries for each username, so a password can't be guessed by trying many. Kept in memory. */
const tries = new Map<string, { count: number; until: number }>();
const MOST_TRIES = 5;
const WAIT_MINUTES = 15;

/** Signs in with a username and password. The same answer for a wrong username or a wrong password. */
export async function signInWithPassword(db: Database, given: { username: string; password: string }, device: string) {
  const username = usernameOf(given.username);
  const now = Date.now();
  const before = tries.get(username);
  if (before && before.until > now && before.count >= MOST_TRIES) {
    throw new NotValid(`Too many tries. Wait ${WAIT_MINUTES} minutes, or open a link from someone at home.`);
  }
  const [found] = await db
    .select({ id: people.id, householdId: people.householdId, passwordHash: people.passwordHash })
    .from(people)
    .where(and(eq(people.username, username), isNull(people.pausedAt), isNull(people.removedAt)));
  const right = found?.passwordHash ? await passwordMatches(given.password, found.passwordHash) : false;
  if (!found || !right) {
    const count = before && before.until > now ? before.count + 1 : 1;
    tries.set(username, { count, until: now + WAIT_MINUTES * 60 * 1000 });
    throw new NotValid("That username and password don't match.");
  }
  tries.delete(username);
  const signedIn = await signIn(db, found.id, device);
  await record({ db, person: { id: found.id, household: { id: found.householdId } } }, "joined");
  return signedIn;
}

/** Someone chooses or changes their own username and password. */
export const setMyLogin = guarded(
  { name: "set_my_login", feature: "household", kind: "save" },
  async ({ db, person }, input: { username: string; password: string }) => {
    checkLogin(input.username, input.password);
    const username = usernameOf(input.username);
    const [taken] = await db.select({ id: people.id }).from(people).where(and(eq(people.username, username), ne(people.id, person.id)));
    if (taken) throw new NotValid("Someone already has that username. Choose another.");
    await db.update(people).set({ username, passwordHash: await hashPassword(input.password) }).where(eq(people.id, person.id));
    return { username };
  },
);

/** The username someone signs in with, if they have one. */
export const myLogin = guarded({ name: "see_my_login", feature: "household", kind: "read" }, async ({ db, person }) => {
  const [found] = await db.select({ username: people.username }).from(people).where(eq(people.id, person.id));
  return { username: found?.username ?? null };
});
