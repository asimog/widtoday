import { and, desc, eq, inArray, isNull } from "drizzle-orm";
import { limits } from "@/config/limits";
import { compare, whatIf } from "@/server/engines/what-if";
import { householdPeople } from "@/server/people";
import { RUNS_HOUSEHOLD } from "@/server/people/manage";
import { guarded, hasAccess, type Context } from "@/server/permissions/guard";
import { NotFound, NotValid } from "@/server/permissions/refusals";
import { canEncrypt, seal, unseal } from "@/server/platform/secrets";
import { creationActions } from "@/server/records/creations";
import { monthlyMoney } from "@/server/records/expenses";
import { repeatingTasks } from "@/server/records/tasks";
import { nowIn } from "@/shared/days";
import { levelInWords, type FamilyMap, type PlanLevel, type PlanPart, type Situation, type WhatIf } from "@/shared/planning";
import { planLevels, planRecords } from "./tables";

const feature = "planning";
// The feature is hidden from everyone else, and so is each action, so neither can be noticed.
const roles = RUNS_HOUSEHOLD;

/** What a record says. `words` is for a wish; `person` is who receives it, acts, or knows. */
export type PlanWords = {
  title: string;
  words?: string | null;
  person?: string | null;
  /** Someone outside the household, as the Owner wrote it. */
  outside?: string | null;
  /** For a role: whether they have agreed. The Owner records the answer; the app never contacts them. */
  agreed?: "yes" | "no" | "not_asked" | null;
  /** For a role: executor or guardian. */
  role?: "executor" | "guardian" | null;
  kept_at?: string | null;
};
export type NewPlan = PlanWords & { part: PlanPart; about_thing?: string | null; about_person?: string | null };

const read = (row: { sealed: string }) => unseal(row.sealed) as PlanWords;

async function write(context: Context, { part, about_thing, about_person, ...words }: NewPlan) {
  const { db, person } = context;
  if (!canEncrypt()) throw new NotValid("This can't be kept safely here yet. DATA_KEY needs to be set first.");
  if (!words.title.trim()) throw new NotValid("Give it a name first.");
  if (about_thing && !(await hasAccess(db, person, about_thing, "see"))) throw new NotFound();
  const people = await householdPeople(db, person.household.id);
  if ([about_person, words.person].some((id) => id && !people.some((each) => each.id === id))) throw new NotFound();
  return { part, aboutThing: about_thing ?? null, aboutPerson: about_person ?? null, sealed: seal({ ...words, title: words.title.trim() }) };
}

export const addPlan = guarded({ name: "add_plan", feature, kind: "save", roles }, async (context, input: NewPlan) => {
  const [added] = await context.db
    .insert(planRecords)
    .values({ ...(await write(context, input)), householdId: context.person.household.id, madeBy: context.person.id })
    .returning({ id: planRecords.id });
  await context.db.insert(planLevels).values({ recordId: added!.id, level: 1, by: context.person.id });
  return added!;
});

async function planOf({ db, person }: Context, id: string) {
  const [found] = await db
    .select()
    .from(planRecords)
    .where(and(eq(planRecords.id, id), eq(planRecords.householdId, person.household.id), isNull(planRecords.removedAt)))
    .for("update");
  if (!found) throw new NotFound();
  return found;
}

export const changePlan = guarded({ name: "change_plan", feature, kind: "save", roles }, async (context, { id, ...input }: { id: string } & Partial<NewPlan>) => {
  const found = await planOf(context, id);
  context.expectVersion(id, found.version);
  const next = await write(context, { ...read(found), about_thing: found.aboutThing, about_person: found.aboutPerson, ...input, part: found.part });
  const version = found.version + 1;
  await context.db.update(planRecords).set({ ...next, version, changedAt: new Date() }).where(eq(planRecords.id, id));
  return { id, version };
});

export const removePlan = guarded({ name: "remove_plan", feature, kind: "save", roles }, async (context, { id }: { id: string }) => {
  await planOf(context, id);
  await context.db.update(planRecords).set({ removedAt: new Date() }).where(eq(planRecords.id, id));
  return { id };
});

/**
 * Says how settled something is. Only a person does this, one step at a time going up, with what each
 * level needs. Moving it down is allowed and remembered. The AI has no way to call it.
 */
export const setPlanLevel = guarded(
  { name: "set_plan_level", feature, kind: "save", roles },
  async (context, input: { id: string; level: PlanLevel; document_date?: string | null; document_place?: string | null; reviewed_by?: string | null; reviewed_on?: string | null }) => {
    const { db, person } = context;
    const found = await planOf(context, input.id);
    if (input.level > found.level + 1) throw new NotValid("Move it up one step at a time.");
    if (input.level === 4 && input.level > found.level && !(input.document_date && input.document_place?.trim())) throw new NotValid("Say the document's date and where it is.");
    if (input.level === 5 && !(input.reviewed_by?.trim() && input.reviewed_on)) throw new NotValid("Say who reviewed it, and when.");
    const { document_date, document_place, reviewed_by, reviewed_on } = input;
    await db.insert(planLevels).values({ recordId: input.id, level: input.level, sealed: seal({ document_date, document_place, reviewed_by, reviewed_on }), by: person.id });
    await db.update(planRecords).set({ level: input.level, changedAt: new Date() }).where(eq(planRecords.id, input.id));
    return { id: input.id };
  },
);

export const seePlans = guarded({ name: "see_plans", feature, kind: "read", roles }, async ({ db, person }, { part }: { part?: PlanPart }) => {
  const found = await db
    .select()
    .from(planRecords)
    .where(and(eq(planRecords.householdId, person.household.id), isNull(planRecords.removedAt), part ? eq(planRecords.part, part) : undefined))
    .orderBy(desc(planRecords.changedAt))
    .limit(limits().rowsPerQuery);
  const levels = found.length
    ? await db.select().from(planLevels).where(inArray(planLevels.recordId, found.map((each) => each.id))).orderBy(desc(planLevels.at))
    : [];
  const people = new Map((await householdPeople(db, person.household.id)).map((each) => [each.id, each.name]));
  const rows = found.map((each) => {
    const words = read(each);
    const last = levels.find((one) => one.recordId === each.id && one.level === each.level);
    const more = last?.sealed ? (unseal(last.sealed) as { reviewed_by?: string; reviewed_on?: string }) : {};
    return {
      id: each.id, part: each.part, ...words, who: (words.person && people.get(words.person)) || words.outside || "",
      about_thing: each.aboutThing, about_person: each.aboutPerson,
      level: each.level, settled: levelInWords(each.level as PlanLevel, more.reviewed_by, more.reviewed_on), version: each.version,
    };
  });
  // Two records that answer the same question differently are both shown as disputed. Neither wins.
  const question = (row: (typeof rows)[number]) =>
    row.part === "keepsake" && row.about_thing ? `keepsake ${row.about_thing}` : row.part === "role" && row.role ? `role ${row.role} ${row.about_person ?? ""}` : null;
  return rows.map((row) => {
    const same = rows.filter((other) => question(other) !== null && question(other) === question(row));
    return { ...row, disputed: new Set(same.map((other) => other.who)).size > 1 };
  });
});

/** Everything the calculation needs, only from what this person may already see. */
async function familyMap(context: Context): Promise<FamilyMap> {
  const { db, person } = context;
  const today = nowIn(person.household.timeZone).date;
  const people = await householdPeople(db, person.household.id);
  const [dependents, papers, objects, plans, money, jobs] = await Promise.all([
    creationActions.dependent.list.inside(context, {}),
    creationActions.document_record.list.inside(context, {}),
    creationActions.object.list.inside(context, {}),
    seePlans.inside(context, {}),
    monthlyMoney(context),
    repeatingTasks(context, today),
  ]);
  type Needs = { needs: { what: string; done_by?: string; stand_in?: string }[]; person?: string };
  const keepsakes = new Set(plans.filter((plan) => plan.part === "keepsake" && (plan.person || plan.outside)).map((plan) => plan.about_thing));
  const agreed = (role: "executor" | "guardian") => plans.some((plan) => plan.part === "role" && plan.role === role && plan.who);
  return {
    people,
    duties: [
      ...dependents.flatMap((each) =>
        (each as unknown as Needs).needs.map((need) => ({
          id: each.id, kind: "care" as const, what: `${need.what} for ${each.name}`, forWho: (each as unknown as Needs).person ?? null,
          doneBy: need.done_by ?? null, standIn: need.stand_in ?? null, source: "recorded" as const,
        })),
      ),
      ...jobs.map((job) => ({ id: job.id, kind: "job" as const, what: job.name, forWho: null, doneBy: job.person, standIn: job.others[0] ?? null, source: "recorded" as const, next: job.next })),
      // Whoever has been paying a bill is taken to be the one who pays it. They can correct that.
      ...money.bills.map((bill) => ({ id: bill.id, kind: "bill" as const, what: bill.name, forWho: null, doneBy: bill.paidBy, standIn: null, source: "inferred" as const, next: bill.next, amount: bill.amount })),
    ],
    income: money.income,
    spending: money.spending,
    savings: money.savings,
    papers: papers.map((each) => {
      const { who_knows, kept_at } = each as unknown as { who_knows?: string[]; kept_at?: string };
      return { id: each.id, name: each.name, knownBy: who_knows ?? [], keptAt: kept_at ?? null };
    }),
    decisions: {
      guardian: agreed("guardian"),
      executor: agreed("executor"),
      wishes: plans.filter((plan) => plan.part === "wish").map((plan) => plan.about_person ?? ""),
      unassigned: objects.filter((each) => !keepsakes.has(each.id)).map(({ id, name }) => ({ id, name })),
    },
  };
}

/** Runs only when someone chooses to. Nothing about it is kept, shared or mentioned anywhere else. */
export const runWhatIf = guarded(
  { name: "what_if", feature, kind: "read", roles },
  async (context, { person, situation, before }: { person: string; situation: Situation; before?: WhatIf }) => {
    const map = await familyMap(context);
    if (!map.people.some((each) => each.id === person)) throw new NotFound();
    const look = whatIf(map, person, situation);
    return { ...look, since: before ? compare(before, look) : null };
  },
);
