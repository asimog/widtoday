import { and, desc, eq, gte, inArray, isNotNull, lt, notInArray, sql } from "drizzle-orm";
import { limits } from "@/config/limits";
import { lockHousehold } from "@/server/people";
import { database } from "@/server/platform/database";
import { guarded } from "@/server/permissions/guard";
import { NotFound, NotValid } from "@/server/permissions/refusals";
import { env } from "@/config/env";
import { RUNS_HOUSEHOLD } from "@/server/people/manage";
import { chosen } from "@/server/safety";
import { spendFromTestBudget } from "./test-budget";
import { aiUse, jobs } from "./tables";

const feature = "modules";
type State = (typeof jobs.$inferSelect)["state"];
const ACTIVE: State[] = ["waiting", "working", "checking"];

export class SpendingLimit extends Error {}

export const startJob = guarded(
  {
    name: "ask",
    feature,
    kind: "save",
    begins: {
      when: (input: { id: string; request: string; moduleId?: string }) => !input.moduleId,
      what: () => "make a module of their own",
    },
  },
  async ({ db, person }, input) => {
    if (person.household.sample) {
      const [today] = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(jobs)
        .where(and(eq(jobs.householdId, person.household.id), gte(jobs.createdAt, sql`now() - interval '1 day'`)));
      if (today!.count >= limits().demoRequestsPerDay) {
        throw new NotValid("You've made all this sample home can make in a day. Everything already here still works.");
      }
    }
    const [job] = await db
      .insert(jobs)
      .values({
        id: input.id,
        householdId: person.household.id,
        personId: person.id,
        kind: input.moduleId ? "change" : "make",
        request: input.request,
        moduleId: input.moduleId,
      })
      .returning({ id: jobs.id });
    return job!;
  },
);

/** Writing the next parts of a story someone is already reading. Reading on needs no new yes. */
export const startStoryJob = guarded(
  { name: "continue_story", feature: "household", kind: "save", touches: async (input: { id: string }) => ({ id: input.id, access: "see" }) },
  async ({ db, person }, { id }) => {
    const [job] = await db
      .insert(jobs)
      .values({ householdId: person.household.id, personId: person.id, kind: "change", request: "Write the next part", moduleId: id, state: "working" })
      .returning({ id: jobs.id });
    return job!.id;
  },
);
export const finishStoryJob = guarded(
  { name: "finish_story", feature: "household", kind: "save" },
  async ({ db, person }, { id, ...change }: { id: string; state: "saved" | "failed"; message?: string; details: string[] }) => {
    await db.update(jobs).set({ ...change, changedAt: new Date() }).where(and(eq(jobs.id, id), eq(jobs.personId, person.id)));
    return {};
  },
);

/** Working out who is in the family from one sentence. What they wrote isn't kept. */
export const startFamilyJob = guarded(
  { name: "describe_family", feature: "household", kind: "save", roles: RUNS_HOUSEHOLD },
  async ({ db, person }, { id }: { id: string }) => {
    await db.insert(jobs).values({ id, householdId: person.household.id, personId: person.id, kind: "make", request: "Describe the family", state: "saved" });
    return {};
  },
);

/** Something only the people who run the home can ask. What it was isn't kept, or what kind of thing it was. */
export const startPrivateJob = guarded({ name: "ask_in_private", feature: "household", kind: "save", roles: RUNS_HOUSEHOLD }, async ({ db, person }, { id }: { id: string }) => {
  await db.insert(jobs).values({ id, householdId: person.household.id, personId: person.id, kind: "make", request: "", state: "saved" });
  return {};
});

/** Writing the first modules of someone's home. It is their own home, so it needs nobody's yes. */
export const startHomeJob = guarded({ name: "start_home", feature: "household", kind: "save" }, async ({ db, person }, { id }: { id: string }) => {
  await db.insert(jobs).values({ id, householdId: person.household.id, personId: person.id, kind: "make", request: "Set up a home", state: "working" });
  return {};
});

export const setJob = guarded(
  { name: "update_request", feature, kind: "save" },
  async ({ db, person }, { id, ...change }: { id: string; state: State; message?: string; details?: string[]; moduleId?: string }) => {
    const [job] = await db
      .update(jobs)
      .set({ ...change, changedAt: new Date() })
      // A request that was stopped stays stopped.
      .where(and(eq(jobs.id, id), eq(jobs.personId, person.id), inArray(jobs.state, [...ACTIVE, change.state])))
      .returning({ id: jobs.id });
    if (!job) throw new NotFound();
    return job;
  },
);

const shown = {
  id: jobs.id,
  kind: jobs.kind,
  state: jobs.state,
  message: jobs.message,
  details: jobs.details,
  draft: jobs.draft,
  moduleId: jobs.moduleId,
};

/** A job belongs to the person who asked, and nobody else. */
export const readJob = guarded(
  { name: "see_request", feature, kind: "read" },
  async ({ db, person }, { id }: { id: string }) => {
    const [job] = await db
      .select(shown)
      .from(jobs)
      .where(and(eq(jobs.id, id), eq(jobs.personId, person.id)));
    if (!job) throw new NotFound();
    return job;
  },
);

/** The request still being worked on when a page was closed, if there is one. */
export const unfinishedJob = guarded({ name: "see_unfinished", feature, kind: "read" }, async ({ db, person }) => {
  const tooOld = sql`now() - make_interval(secs => ${limits().aiRequestSeconds * 2})`;
  const [job] = await db
    .select(shown)
    .from(jobs)
    .where(and(eq(jobs.personId, person.id), inArray(jobs.state, ACTIVE), gte(jobs.createdAt, tooOld)))
    .orderBy(desc(jobs.createdAt))
    .limit(1);
  return job ?? null;
});

/** Stops a request from any device. The work notices within a second or two. */
export const cancelJob = guarded(
  { name: "stop_request", feature, kind: "save" },
  async ({ db, person }, { id }: { id: string }) => {
    const [job] = await db
      .update(jobs)
      .set({ state: "cancelled", message: "Stopped. Nothing has changed.", changedAt: new Date() })
      .where(and(eq(jobs.id, id), eq(jobs.personId, person.id), inArray(jobs.state, ACTIVE)))
      .returning({ id: jobs.id });
    if (!job) throw new NotFound();
    return job;
  },
);

/** For the work itself, which already belongs to the person who asked. */
export async function isCancelled(id: string) {
  const [job] = await (await database()).select({ state: jobs.state }).from(jobs).where(eq(jobs.id, id));
  return job?.state === "cancelled";
}

export async function saveDraft(id: string, draft: string) {
  await (await database()).update(jobs).set({ draft, changedAt: new Date() }).where(eq(jobs.id, id));
}

/**
 * Holds back the most a call could cost before it is made. Refuses if that would pass a limit,
 * or if there is no limit at all.
 */
export async function reserve(given: {
  householdId: string;
  jobId: string;
  model: string;
  promptVersion: string;
  dollars: number;
}) {
  const { aiMonthlySpend: most, aiTestSpend } = limits();
  const db = await database();
  // The people who run the household can lower what the deployment allows, never raise it.
  const lower = await chosen(db, given.householdId, "monthly_spend");
  const aiMonthlySpend = most === null ? lower : lower === null ? most : Math.min(most, lower);
  if (aiMonthlySpend === null && aiTestSpend === null) throw new SpendingLimit("No spending limit is set.");
  const id = await db.transaction(async (tx) => {
    // One at a time for each household, so two requests can't both fit under the limit.
    await lockHousehold(tx, given.householdId);
    // Every visitor to a sample family has a home of their own, so there the limit covers them all together.
    const together = env().sampleFamily;
    if (together) await tx.execute(sql`select pg_advisory_xact_lock(hashtext('widtoday-spending'))`);
    if (aiMonthlySpend !== null) {
      const [spent] = await tx
        .select({ dollars: sql<number>`coalesce(sum(${aiUse.dollars}), 0)::float8` })
        .from(aiUse)
        .where(and(together ? undefined : eq(aiUse.householdId, given.householdId), gte(aiUse.createdAt, sql`date_trunc('month', now())`)));
      if (spent!.dollars + given.dollars > aiMonthlySpend) throw new SpendingLimit("The monthly limit is reached.");
    }
    const [row] = await tx.insert(aiUse).values(given).returning({ id: aiUse.id });
    if (!spendFromTestBudget(given.dollars)) throw new SpendingLimit("The testing limit is reached.");
    return row!.id;
  });

  return {
    /** Replaces what was held back with the real cost. */
    settle: async (result: Partial<Omit<typeof aiUse.$inferInsert, "dollars">> & { dollars: number }) => {
      spendFromTestBudget(result.dollars - given.dollars);
      await db.update(aiUse).set({ ...result, finished: true }).where(eq(aiUse.id, id));
    },
  };
}

/** What the AI has cost this month, for the people who run the household. Members are never charged. */
export const seeSpending = guarded({ name: "see_spending", feature: "household", kind: "read", roles: RUNS_HOUSEHOLD }, async ({ db, person }) => {
  const [spent] = await db
    .select({ dollars: sql<number>`coalesce(sum(${aiUse.dollars}), 0)::float8`, requests: sql<number>`count(distinct ${aiUse.jobId})::int` })
    .from(aiUse)
    .where(and(eq(aiUse.householdId, person.household.id), gte(aiUse.createdAt, sql`date_trunc('month', now())`)));
  return { ...spent!, most: limits().aiMonthlySpend, chosen: await chosen(db, person.household.id, "monthly_spend") };
});

/**
 * Part of the daily tidy: closes requests that were cut off, such as by a restart, so nobody is left
 * waiting, and lets go of unfinished screens.
 */
export async function tidyJobs() {
  const db = await database();
  const tooOld = sql`now() - make_interval(secs => ${limits().aiRequestSeconds * 2})`;
  const closed = await db
    .update(jobs)
    .set({ state: "failed", message: "This was cut off before it finished. Ask again to try once more.", changedAt: new Date() })
    .where(and(inArray(jobs.state, ACTIVE), lt(jobs.createdAt, tooOld)))
    .returning({ id: jobs.id });
  await db.update(jobs).set({ draft: null }).where(and(isNotNull(jobs.draft), notInArray(jobs.state, ACTIVE)));
  return { closed: closed.length };
}
