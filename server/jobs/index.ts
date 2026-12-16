import { and, desc, eq, gte, inArray, isNotNull, lt, notInArray, sql } from "drizzle-orm";
import { limits } from "@/config/limits";
import { lockHousehold } from "@/server/people";
import { database } from "@/server/platform/database";
import { guarded } from "@/server/permissions/guard";
import { NotFound } from "@/server/permissions/refusals";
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
  const { aiMonthlySpend, aiTestSpend } = limits();
  if (aiMonthlySpend === null && aiTestSpend === null) throw new SpendingLimit("No spending limit is set.");
  const db = await database();
  const id = await db.transaction(async (tx) => {
    // One at a time for each household, so two requests can't both fit under the limit.
    await lockHousehold(tx, given.householdId);
    if (aiMonthlySpend !== null) {
      const [spent] = await tx
        .select({ dollars: sql<number>`coalesce(sum(${aiUse.dollars}), 0)::float8` })
        .from(aiUse)
        .where(and(eq(aiUse.householdId, given.householdId), gte(aiUse.createdAt, sql`date_trunc('month', now())`)));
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
