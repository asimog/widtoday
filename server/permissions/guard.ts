import { createHash } from "node:crypto";
import { and, eq, gt, inArray, isNotNull, isNull, or, type SQL } from "drizzle-orm";
import type { PgColumn } from "drizzle-orm/pg-core";
import { features } from "@/config/features";
import { householdPeople, personOf, type Person, type Role, type Session } from "@/server/people";
import { database, type Database } from "@/server/platform/database";
import { AskFirst, NotFound, NotValid, OutOfDate, SignedOut } from "./refusals";
import { approvals, featuresOff, personRules, savedRequests, shares, things } from "./tables";

export type Access = "see" | "add" | "own";

export type Action<Input> = {
  name: string;
  feature: string;
  kind: "read" | "save";
  /** Left out when every role may do it. */
  roles?: readonly Role[];
  /** The existing thing this touches, and the access it needs. */
  touches?: (input: Input, db: Database) => Promise<{ id: string; access: Access } | null>;
};

export type Context = {
  /** For a save, everything happens inside one transaction. */
  db: Database;
  person: Person;
  /** Limits a query to the things this person may use. Every list of records goes through it. */
  mayUse: (thingId: PgColumn, access: Access) => SQL;
  /** Refuses a save that was based on an older version. */
  expectVersion: (id: string, current: number) => void;
};

export type Call = {
  /** The versions the screen was showing. Leave out only when the server itself is the caller. */
  basedOn?: Record<string, number>;
  /** Made once for each press of a button. */
  requestKey?: string;
  /** Run inside a transaction that is already open. */
  db?: Database;
};

const enough: Record<Access, ("see" | "add")[]> = { see: ["see", "add"], add: ["add"], own: [] };

function usableBy(db: Database, person: Person, access: Access) {
  const shared = db
    .select({ id: shares.thingId })
    .from(shares)
    .where(and(eq(shares.personId, person.id), inArray(shares.access, enough[access])));
  return db
    .select({ id: things.id })
    .from(things)
    .where(
      and(
        eq(things.householdId, person.household.id),
        isNull(things.deletedAt),
        access === "own"
          ? eq(things.ownerId, person.id)
          : or(eq(things.ownerId, person.id), inArray(things.id, shared)),
      ),
    );
}

export async function hasAccess(db: Database, person: Person, id: string, access: Access) {
  const [found] = await db
    .select({ id: things.id })
    .from(things)
    .where(and(eq(things.id, id), inArray(things.id, usableBy(db, person, access))));
  return Boolean(found);
}

/** The features this person has. A private feature is absent, not marked as refused. */
export async function featuresFor(db: Database, person: Person) {
  const off = await db
    .select({ feature: featuresOff.feature })
    .from(featuresOff)
    .where(
      and(
        eq(featuresOff.householdId, person.household.id),
        or(isNull(featuresOff.personId), eq(featuresOff.personId, person.id)),
      ),
    );
  const isOff = new Set(off.map((row) => row.feature));
  return features
    .filter((feature) => !feature.onlyFor || feature.onlyFor.includes(person.role))
    .map((feature) => ({ ...feature, on: !isOff.has(feature.id) }));
}

const subjectOf = (input: unknown) =>
  createHash("sha256").update(JSON.stringify(input) ?? "").digest("hex");

/** Checks 2 to 6, in the order the permissions doc gives. The first failure stops the request. */
async function check<Input>(db: Database, person: Person, action: Action<Input>, input: Input) {
  // 2. Their role allows this kind of action
  if (action.roles && !action.roles.includes(person.role)) throw new NotFound();

  // 3. The feature is on. What was already made with it can still be opened.
  const feature = (await featuresFor(db, person)).find((each) => each.id === action.feature);
  if (!feature || (!feature.on && action.kind === "save")) throw new NotFound();

  // 4. No rule set for them says no
  const [rule] = await db
    .select({ answer: personRules.answer })
    .from(personRules)
    .where(and(eq(personRules.personId, person.id), eq(personRules.action, action.name)));
  if (rule?.answer === "no") throw new NotFound();

  // 5. If someone must agree first, there is a fresh yes for exactly this
  if (rule?.answer === "ask") {
    const [agreed] = await db
      .update(approvals)
      .set({ usedAt: new Date() })
      .where(
        and(
          eq(approvals.personId, person.id),
          eq(approvals.action, action.name),
          eq(approvals.subject, subjectOf(input)),
          isNotNull(approvals.approvedBy),
          isNull(approvals.usedAt),
          gt(approvals.expiresAt, new Date()),
        ),
      )
      .returning({ id: approvals.id });
    if (!agreed) throw new AskFirst();
  }

  // 6. They own the thing, or it was shared with them
  if (action.touches) {
    const thing = await action.touches(input, db);
    if (!thing || !(await hasAccess(db, person, thing.id, thing.access))) throw new NotFound();
  }
}

/** The answer already given to this exact press of a button, if there is one. */
async function earlierAnswer(db: Database, person: Person, action: string, key: string) {
  const [earlier] = await db
    .select()
    .from(savedRequests)
    .where(and(eq(savedRequests.personId, person.id), eq(savedRequests.key, key)));
  if (earlier && earlier.action !== action) throw new NotValid("That couldn't be saved. Try again.");
  return earlier;
}

/**
 * The only way to make a function that reads or saves family data. It takes the session first,
 * and the handler never runs unless every check passes.
 */
export function guarded<Input, Output>(
  action: Action<Input>,
  handler: (context: Context, input: Input) => Promise<Output>,
) {
  const call = async (session: Session, input: Input, options: Call = {}): Promise<Output> => {
    const outer = options.db ?? (await database());
    const run = async (db: Database) => {
      const { basedOn } = options;
      const requestKey = action.kind === "save" ? options.requestKey : undefined;

      // 1. A valid signed-in person
      const person = await personOf(db, session);
      if (!person) throw new SignedOut();

      if (requestKey) {
        const earlier = await earlierAnswer(db, person, action.name, requestKey);
        if (earlier) return earlier.answer as Output;
      }
      await check(db, person, action, input);

      if (requestKey) {
        const [first] = await db
          .insert(savedRequests)
          .values({ personId: person.id, key: requestKey, action: action.name })
          .onConflictDoNothing()
          .returning({ key: savedRequests.key });
        if (!first) {
          // The same press arrived twice at once, and the other one has just finished.
          return (await earlierAnswer(db, person, action.name, requestKey))!.answer as Output;
        }
      }

      const output = await handler(
        {
          db,
          person,
          mayUse: (thingId, access) => inArray(thingId, usableBy(db, person, access)),
          expectVersion: (id, current) => {
            if (basedOn && basedOn[id] !== current) throw new OutOfDate({ [id]: current });
          },
        },
        input,
      );

      if (requestKey) {
        await db
          .update(savedRequests)
          .set({ answer: output ?? null })
          .where(and(eq(savedRequests.personId, person.id), eq(savedRequests.key, requestKey)));
      }
      return output;
    };
    return action.kind === "save" ? outer.transaction((tx) => run(tx)) : run(outer);
  };
  return Object.assign(call, { action });
}

export type Guarded<Input, Output> = ReturnType<typeof guarded<Input, Output>>;

/** Makes the owned, shareable part of a new record. Called from inside a guarded save. */
export async function createThing(
  { db, person }: Context,
  kind: string,
  shareWith: { person: string; can: "see" | "add" }[] = [],
  ownerId = person.id,
) {
  const [thing] = await db
    .insert(things)
    .values({ householdId: person.household.id, kind, ownerId })
    .returning({ id: things.id });
  const others = [...new Map(shareWith.map((share) => [share.person, share])).values()].filter(
    (share) => share.person !== person.id,
  );
  if (others.length) {
    const known = new Set((await householdPeople(db, person.household.id)).map((each) => each.id));
    if (others.some((share) => !known.has(share.person))) throw new NotFound();
    await db.insert(shares).values(
      others.map((share) => ({
        thingId: thing!.id,
        personId: share.person,
        access: share.can,
        sharedBy: person.id,
      })),
    );
  }
  return thing!.id;
}

/** Who a thing is shared with. Only its owner is told. */
export async function sharedWith({ db, person }: Pick<Context, "db" | "person">, id: string) {
  if (!(await hasAccess(db, person, id, "own"))) return [];
  return db.select({ person: shares.personId, can: shares.access }).from(shares).where(eq(shares.thingId, id));
}

/** Puts away something its owner has just made and nobody has used, such as after a failed request. */
export const discard = guarded(
  {
    name: "discard",
    feature: "modules",
    kind: "save",
    touches: async (input: { id: string }) => ({ id: input.id, access: "own" }),
  },
  async ({ db }, { id }) => {
    await db.update(things).set({ deletedAt: new Date() }).where(eq(things.id, id));
    return { id };
  },
);
