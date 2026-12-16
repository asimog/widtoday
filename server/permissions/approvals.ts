import { and, asc, eq, gt, isNotNull, isNull, ne, or } from "drizzle-orm";
import { limits } from "@/config/limits";
import { namesOf } from "@/server/people";
import { RUNS_HOUSEHOLD } from "@/server/people/manage";
import { record } from "./activity";
import { EVERYONE, guarded } from "./guard";
import { NotFound, NotValid } from "./refusals";
import { setRule } from "./settings";
import { approvals, personRules } from "./tables";

const feature = "household";

/** What others are waiting for a yes to. It says what they want to do, never what is inside it. */
export const waitingForYes = guarded(
  { name: "see_asks", feature, kind: "read", roles: RUNS_HOUSEHOLD },
  async ({ db, person }) => {
    const found = await db
      .select()
      .from(approvals)
      .where(
        and(eq(approvals.householdId, person.household.id), isNull(approvals.answer), ne(approvals.personId, person.id)),
      )
      .orderBy(asc(approvals.createdAt));
    const names = await namesOf(db, found.flatMap((each) => [each.personId, ...each.affects.filter((id) => id !== EVERYONE)]));
    return found.map((each) => ({
      id: each.id,
      who: names.get(each.personId) ?? "",
      what: each.what,
      request: each.request,
      affects: each.affects.includes(EVERYONE) ? ["the whole family"] : each.affects.map((id) => names.get(id) ?? "").filter(Boolean),
    }));
  },
);

export type Decision = "once" | "always" | "no";

export const decide = guarded(
  { name: "answer_ask", feature, kind: "save", roles: RUNS_HOUSEHOLD },
  async (context, input: { id: string; decision: Decision; note?: string }) => {
    const { db, person } = context;
    const [ask] = await db
      .select()
      .from(approvals)
      .where(and(eq(approvals.id, input.id), eq(approvals.householdId, person.household.id), ne(approvals.personId, person.id)))
      .for("update");
    if (!ask) throw new NotFound();
    if (ask.answer) throw new NotValid("Someone has already answered this.");

    const yes = input.decision !== "no";
    await db
      .update(approvals)
      .set({
        answer: yes ? "yes" : "no",
        note: input.note?.trim() || null,
        answeredBy: person.id,
        expiresAt: yes ? new Date(Date.now() + limits().approvalHours * 60 * 60 * 1000) : null,
      })
      .where(eq(approvals.id, ask.id));
    if (input.decision === "always") {
      await setRule(db, person.household.id, ask.personId, ask.feature, "on");
      await db.delete(personRules).where(
        and(eq(personRules.personId, ask.personId), eq(personRules.action, ask.action), eq(personRules.answer, "ask")),
      );
    }
    await record(context, yes ? "agreed" : "refused", { personId: ask.personId });
    return { id: ask.id };
  },
);

/** What the person asking is waiting for, and answers they haven't seen yet. */
export const myAsks = guarded({ name: "see_my_asks", feature, kind: "read" }, async ({ db, person }) => {
  const found = await db
    .select()
    .from(approvals)
    .where(
      and(
        eq(approvals.personId, person.id),
        isNull(approvals.seenAt),
        isNull(approvals.usedAt),
        or(isNull(approvals.answer), eq(approvals.answer, "no"), and(isNotNull(approvals.expiresAt), gt(approvals.expiresAt, new Date()))),
      ),
    )
    .orderBy(asc(approvals.createdAt));
  const names = await namesOf(db, found.flatMap((each) => each.answeredBy ?? []));
  return found.map((each) => ({
    id: each.id,
    what: each.request ?? each.what,
    request: each.request,
    answer: each.answer,
    note: each.note,
    by: each.answeredBy ? (names.get(each.answeredBy) ?? null) : null,
  }));
});

export const seenAnswer = guarded(
  { name: "see_answer", feature, kind: "save" },
  async ({ db, person }, input: { id: string }) => {
    const [seen] = await db
      .update(approvals)
      .set({ seenAt: new Date() })
      .where(and(eq(approvals.id, input.id), eq(approvals.personId, person.id), isNotNull(approvals.answer)))
      .returning({ id: approvals.id });
    if (!seen) throw new NotFound();
    return seen;
  },
);

/** A yes is for getting something done. If the request that used it failed, it can be used again. */
export const giveBackYes = guarded(
  { name: "keep_yes", feature, kind: "save" },
  async ({ db, person }, input: { jobId: string }) => {
    await db
      .update(approvals)
      .set({ usedAt: null, usedIn: null, seenAt: null })
      .where(and(eq(approvals.personId, person.id), eq(approvals.usedIn, input.jobId)));
    return {};
  },
);
