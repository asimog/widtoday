import { and, eq, gte, sql } from "drizzle-orm";
import { limits } from "@/config/limits";
import { lockHousehold } from "@/server/people";
import { database } from "@/server/platform/database";
import { guarded } from "@/server/permissions/guard";
import { NotFound } from "@/server/permissions/refusals";
import { spendFromTestBudget } from "./test-budget";
import { aiUse, jobs } from "./tables";

const feature = "modules";
type State = (typeof jobs.$inferSelect)["state"];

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
  async ({ db, person }, { id, ...change }: { id: string; state: State; message?: string; moduleId?: string }) => {
    const [job] = await db
      .update(jobs)
      .set({ ...change, changedAt: new Date() })
      .where(and(eq(jobs.id, id), eq(jobs.personId, person.id)))
      .returning({ id: jobs.id });
    if (!job) throw new NotFound();
    return job;
  },
);

/** A job belongs to the person who asked, and nobody else. */
export const readJob = guarded(
  { name: "see_request", feature, kind: "read" },
  async ({ db, person }, { id }: { id: string }) => {
    const [job] = await db
      .select({ id: jobs.id, state: jobs.state, message: jobs.message, moduleId: jobs.moduleId })
      .from(jobs)
      .where(and(eq(jobs.id, id), eq(jobs.personId, person.id)));
    if (!job) throw new NotFound();
    return job;
  },
);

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
