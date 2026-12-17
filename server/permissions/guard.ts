import { createHash } from "node:crypto";
import { and, eq, gt, inArray, isNull, lt, or, sql, type SQL } from "drizzle-orm";
import type { PgColumn } from "drizzle-orm/pg-core";
import { features, startsOn } from "@/config/features";
import { householdPeople, personOf, type Person, type Role, type Session } from "@/server/people";
import { database, type Database } from "@/server/platform/database";
import { seal, unseal } from "@/server/platform/secrets";
import { AskFirst, NotFound, NotValid, OutOfDate, SignedOut } from "./refusals";
import { record } from "./activity";
import { approvals, featureRules, personRules, savedRequests, shares, things } from "./tables";

/** See it, add to it as well, or change how it works too. */
export type ShareAccess = "see" | "add" | "change";
export type Access = ShareAccess | "own";
/** Used in place of a person's id to mean the whole household. */
export const EVERYONE = "everyone";

export type Action<Input> = {
  name: string;
  feature: string;
  kind: "read" | "save";
  /** What it answers is encrypted where presses are remembered, because it says something private. */
  secret?: boolean;
  /** Left out when every role may do it. */
  roles?: readonly Role[];
  /** The existing thing this touches, and the access it needs. */
  touches?: (input: Input, db: Database) => Promise<{ id: string; access: Access } | null>;
  /** Starts something new with the feature. These wait for a yes while the feature is set to ask. */
  begins?: {
    /** Left out when every use of the action starts something new. */
    when?: (input: Input) => boolean;
    /** What an adult reads: "Aarav would like to …" */
    what: (input: Input) => string;
    /** The other people it would reach. */
    affects?: (input: Input) => string[];
  };
};

export type Context = {
  /** For a save, everything happens inside one transaction. */
  db: Database;
  person: Person;
  /** The device being used. */
  signInId: string;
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
  /**
   * Set when the AI is doing this for a request. A yes then covers the request in the person's own
   * words, because the AI may word the details differently the next time.
   */
  asked?: { request: string; jobId: string };
};

const enough: Record<Access, ShareAccess[]> = {
  see: ["see", "add", "change"],
  add: ["add", "change"],
  change: ["change"],
  own: [],
};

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
          : or(eq(things.ownerId, person.id), inArray(things.everyone, enough[access]), inArray(things.id, shared)),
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

export type Answer = "on" | "ask" | "off";

/** The features this person has. A private feature is absent, not marked as refused. */
export async function featuresFor(db: Database, person: Person) {
  const rules = await db
    .select({ feature: featureRules.feature, personId: featureRules.personId, answer: featureRules.answer })
    .from(featureRules)
    .where(
      and(
        eq(featureRules.householdId, person.household.id),
        or(isNull(featureRules.personId), eq(featureRules.personId, person.id)),
      ),
    );
  return features
    .filter((feature) => !feature.onlyFor || feature.onlyFor.includes(person.role))
    .map((feature) => {
      const all = rules.find((rule) => rule.feature === feature.id && !rule.personId)?.answer;
      const own = rules.find((rule) => rule.feature === feature.id && rule.personId)?.answer;
      // Off for the household is off for everyone. Otherwise what was chosen for the person wins. A
      // choice for everyone doesn't turn on what children start without: that is chosen for each child.
      const chosen = all === "off" ? "off" : (own ?? (startsOn(feature, person.role) ? all : undefined));
      const answer: Answer = feature.group === "core" ? "on" : (chosen ?? (startsOn(feature, person.role) ? "on" : "off"));
      return { ...feature, answer, chosen: chosen !== undefined };
    });
}

const subjectOf = (input: unknown, asked: Call["asked"]) =>
  createHash("sha256")
    .update(asked ? `request:${asked.request.trim().toLowerCase()}` : (JSON.stringify(input) ?? ""))
    .digest("hex");

/** Puts the question to the adults. Asking again while they haven't answered changes nothing. */
async function askAnAdult<Input>(db: Database, person: Person, action: Action<Input>, input: Input, asked: Call["asked"]) {
  const affects = (action.begins?.affects?.(input) ?? []).filter((id) => id !== person.id);
  await db
    .insert(approvals)
    .values({
      householdId: person.household.id,
      personId: person.id,
      action: action.name,
      feature: action.feature,
      subject: subjectOf(input, asked),
      what: action.begins?.what(input) ?? features.find((each) => each.id === action.feature)!.name,
      request: asked?.request.trim(),
      affects: [...new Set(affects)],
    })
    .onConflictDoNothing();
}

/** Checks 2 to 6, in the order the permissions doc gives. The first failure stops the request. */
async function check<Input>(db: Database, person: Person, action: Action<Input>, input: Input, asked: Call["asked"]) {
  // 2. Their role allows this kind of action
  if (action.roles && !action.roles.includes(person.role)) throw new NotFound();

  // 3. The feature is on. What was already made with it can still be opened.
  const feature = (await featuresFor(db, person)).find((each) => each.id === action.feature);
  if (!feature) throw new NotFound();
  if (feature.answer === "off" && action.kind === "save") {
    // A child who simply doesn't start with this can still use what someone gave or shared with them,
    // such as ticking off a chore. Turning it off for them stops that too.
    const given = !feature.chosen && action.touches && !action.begins;
    if (!given) throw new NotFound();
  }

  // 4. No rule set for them says no
  const [rule] = await db
    .select({ answer: personRules.answer })
    .from(personRules)
    .where(and(eq(personRules.personId, person.id), eq(personRules.action, action.name)));
  if (rule?.answer === "no") throw new NotFound();

  // 5. If someone must agree first, there is a fresh yes for exactly this
  if (rule?.answer === "ask" || (feature.answer === "ask" && action.begins && (action.begins.when?.(input) ?? true))) {
    const [agreed] = await db
      .update(approvals)
      .set({ usedAt: new Date(), seenAt: new Date(), usedIn: asked?.jobId })
      .where(
        and(
          eq(approvals.personId, person.id),
          eq(approvals.action, action.name),
          eq(approvals.subject, subjectOf(input, asked)),
          eq(approvals.answer, "yes"),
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
  const remembered = (answer: unknown) => (action.secret && answer ? unseal((answer as { sealed: string }).sealed) : answer) as Output;
  const call = async (session: Session, input: Input, options: Call = {}): Promise<Output> => {
    const outer = await database();
    const run = async (db: Database) => {
      const { basedOn } = options;
      const requestKey = action.kind === "save" ? options.requestKey : undefined;

      // 1. A valid signed-in person
      const person = await personOf(db, session);
      if (!person) throw new SignedOut();

      if (requestKey) {
        const earlier = await earlierAnswer(db, person, action.name, requestKey);
        if (earlier) return remembered(earlier.answer);
      }
      await check(db, person, action, input, options.asked);

      if (requestKey) {
        const [first] = await db
          .insert(savedRequests)
          .values({ personId: person.id, key: requestKey, action: action.name })
          .onConflictDoNothing()
          .returning({ key: savedRequests.key });
        if (!first) {
          // The same press arrived twice at once, and the other one has just finished.
          return remembered((await earlierAnswer(db, person, action.name, requestKey))!.answer);
        }
      }

      const output = await handler(
        {
          db,
          person,
          signInId: session.signInId,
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
          .set({ answer: action.secret ? { sealed: seal(output ?? null) } : (output ?? null) })
          .where(and(eq(savedRequests.personId, person.id), eq(savedRequests.key, requestKey)));
      }
      return output;
    };
    try {
      return await (action.kind === "save" ? outer.transaction((tx) => run(tx)) : run(outer));
    } catch (error) {
      if (error instanceof AskFirst) {
        // After the save was undone, so the question itself is kept.
        const person = await personOf(outer, session);
        if (person) await askAnAdult(outer, person, action, input, options.asked);
      }
      throw error;
    }
  };
  /**
   * The same work from inside another guarded function, as the same person and in the same
   * transaction. Their access to the thing it touches is checked again.
   */
  const inside = async (context: Context, input: Input): Promise<Output> => {
    const thing = await action.touches?.(input, context.db);
    if (action.touches && (!thing || !(await hasAccess(context.db, context.person, thing.id, thing.access)))) throw new NotFound();
    return handler(context, input);
  };
  return Object.assign(call, { action, inside });
}

export type Guarded<Input, Output> = ReturnType<typeof guarded<Input, Output>>;

/**
 * The same work as another person in the household. Only for doing what that person asked for, once
 * the one it needed a yes from has agreed. Everything after it is still checked, as them.
 */
export const insteadOf = (context: Context, person: Person): Context => ({
  ...context,
  person,
  mayUse: (thingId, access) => inArray(thingId, usableBy(context.db, person, access)),
});

/** Makes the owned, shareable part of a new record. Called from inside a guarded save. */
export async function createThing(
  { db, person }: Context,
  kind: string,
  shareWith: { person: string; can: ShareAccess }[] = [],
  ownerId = person.id,
) {
  const everyone = shareWith.find((share) => share.person === EVERYONE)?.can ?? null;
  const [thing] = await db
    .insert(things)
    .values({ householdId: person.household.id, kind, ownerId, everyone })
    .returning({ id: things.id });
  const others = [...new Map(shareWith.map((share) => [share.person, share])).values()].filter(
    (share) => share.person !== person.id && share.person !== EVERYONE,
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
    for (const share of others) await record({ db, person }, "shared", { kind, thingId: thing!.id, personId: share.person });
  }
  if (everyone) await record({ db, person }, "shared", { kind, thingId: thing!.id });
  return thing!.id;
}

/** Everyone who may see a thing now, its owner included. For deciding what may be said in front of them. */
export async function whoMaySee(db: Database, id: string, householdId: string): Promise<string[]> {
  const [thing] = await db.select({ owner: things.ownerId, everyone: things.everyone }).from(things).where(and(eq(things.id, id), eq(things.householdId, householdId), isNull(things.deletedAt)));
  if (!thing) return [];
  const here = (await householdPeople(db, householdId)).map((each) => each.id);
  if (thing.everyone) return here;
  const shared = (await db.select({ id: shares.personId }).from(shares).where(eq(shares.thingId, id))).map((each) => each.id);
  return here.filter((each) => each === thing.owner || shared.includes(each));
}

/** The people a thing reaches besides its owner. Only its owner is told. */
export async function sharedWith({ db, person }: Pick<Context, "db" | "person">, id: string): Promise<string[]> {
  const [thing] = await db.select({ everyone: things.everyone }).from(things).where(and(eq(things.id, id), eq(things.ownerId, person.id)));
  if (!thing) return [];
  const people = thing.everyone
    ? (await householdPeople(db, person.household.id)).map((each) => each.id)
    : (await db.select({ id: shares.personId }).from(shares).where(eq(shares.thingId, id))).map((each) => each.id);
  return people.filter((each) => each !== person.id);
}

/** Lets someone in, if they can't already get in. Used when a task is given to them. */
export async function shareIfNeeded({ db, person }: Context, thingId: string, personId: string, access: ShareAccess) {
  const [thing] = await db.select().from(things).where(eq(things.id, thingId)).for("update");
  if (!thing || thing.ownerId === personId || thing.everyone) return;
  const [added] = await db
    .insert(shares)
    .values({ thingId, personId, access, sharedBy: person.id })
    .onConflictDoNothing()
    .returning({ id: shares.thingId });
  if (!added) return;
  await db.update(things).set({ sharingVersion: thing.sharingVersion + 1 }).where(eq(things.id, thingId));
  await record({ db, person }, "shared", { kind: thing.kind, thingId, personId });
}

/**
 * Lets people see something because its owner is showing it to them, such as in a message. Someone
 * who only has it shared with them can point to it, but can't open it to anyone else.
 */
export async function letSee(context: Context, thingId: string, who: string[] | typeof EVERYONE) {
  const { db, person } = context;
  const [thing] = await db.select().from(things).where(eq(things.id, thingId)).for("update");
  if (!thing || thing.ownerId !== person.id) return;
  if (who !== EVERYONE) {
    for (const id of who) if (id !== person.id) await shareIfNeeded(context, thingId, id, "see");
  } else if (!thing.everyone) {
    await db.update(things).set({ everyone: "see", sharingVersion: thing.sharingVersion + 1 }).where(eq(things.id, thingId));
    await record(context, "shared", { kind: thing.kind, thingId });
  }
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

/** Part of the daily tidy: answers to old button presses, which nobody will send again. */
export async function tidyRequests() {
  const gone = await (await database())
    .delete(savedRequests)
    .where(lt(savedRequests.createdAt, sql`now() - interval '2 days'`))
    .returning({ key: savedRequests.key });
  return { removed: gone.length };
}
