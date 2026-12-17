import { and, asc, desc, eq, inArray, isNull, notInArray } from "drizzle-orm";
import { limits } from "@/config/limits";
import { bare, checksOf, disputesIn, joined, lookAhead, openSentence, pictureOf, sentenceFor, settleLook, since, type Settles } from "@/server/engines/plan";
import { householdPeople } from "@/server/people";
import { RUNS_HOUSEHOLD } from "@/server/people/manage";
import { featuresFor, guarded, hasAccess, type Context } from "@/server/permissions/guard";
import { NotFound, NotValid } from "@/server/permissions/refusals";
import { database, type Database } from "@/server/platform/database";
import { canEncrypt, seal, unseal } from "@/server/platform/secrets";
import { dayInWords, nowIn } from "@/shared/days";
import { decisionShape, levelInWords, type Decision, type Kept, type LookSince, type PlanAnswer, type PlanFacts, type PlanLevel, type PlanLook, type PlanView, type Situation, type Who } from "@/shared/planning";
import { fromEarlier } from "./earlier";
import { planFacts } from "./facts";
import { planLevels, planLooks, planRecords } from "./tables";

const feature = "planning";
// The feature is hidden from everyone else, and so is each action, so neither can be noticed.
const roles = RUNS_HOUSEHOLD;
const NOW = ["passing", "acting", "wish"];
type PlanRow = typeof planRecords.$inferSelect;

/** The Owner can take the other's access away at any time. Then there is nothing to open, not only nothing to change. */
async function stillMay({ db, person }: Context) {
  const found = (await featuresFor(db, person)).find((each) => each.id === feature);
  if (!found || found.answer === "off") throw new NotFound();
}
const read = (row: Pick<PlanRow, "part" | "aboutThing" | "aboutPerson" | "sealed">): Decision => {
  const said = unseal(row.sealed);
  return NOW.includes(row.part) ? (said as Decision) : fromEarlier(row, said as Parameters<typeof fromEarlier>[1]);
};
/** What this person may know of: everything that isn't the other's own. */
const theirs = ({ person }: Context, row: PlanRow) => !row.onlyMe || row.madeBy === person.id;

async function rowsOf(context: Context): Promise<{ rows: PlanRow[]; alsoPrivate: string[] }> {
  const { db, person } = context;
  const all = await db.select().from(planRecords).where(and(eq(planRecords.householdId, person.household.id), isNull(planRecords.removedAt))).orderBy(asc(planRecords.changedAt)).limit(limits().rowsPerQuery);
  const people = new Map((await householdPeople(db, person.household.id)).map((each) => [each.id, each.name]));
  const hidden = all.filter((row) => !theirs(context, row));
  return { rows: all.filter((row) => theirs(context, row)), alsoPrivate: [...new Set(hidden.map((row) => people.get(row.madeBy) ?? "Someone"))] };
}

/** The decisions, with what is known about each one worked out. */
async function decisionsIn(context: Context, facts: PlanFacts, rows: PlanRow[]): Promise<Kept[]> {
  const levels = rows.length ? await context.db.select().from(planLevels).where(inArray(planLevels.recordId, rows.map((each) => each.id))).orderBy(desc(planLevels.at)) : [];
  const names = new Map(facts.people.map((each) => [each.id, each.name]));
  const known = rows.map((row) => {
    const last = levels.find((one) => one.recordId === row.id && one.level === row.level);
    const more = last?.sealed ? (unseal(last.sealed) as { reviewed_by?: string | null; reviewed_on?: string | null }) : {};
    const changed = nowIn(context.person.household.timeZone, row.changedAt).date;
    return {
      ...read(row), id: row.id, version: row.version, level: row.level as PlanLevel, settled: levelInWords(row.level as PlanLevel, more.reviewed_by, more.reviewed_on && dayInWords(more.reviewed_on, facts.today)),
      onlyMe: row.onlyMe, mine: row.madeBy === context.person.id, by: names.get(row.madeBy) ?? "", byId: row.madeBy, changed,
    };
  });
  const disputed = disputesIn(facts, known);
  return known.map((each) => ({ ...each, said: sentenceFor(facts, each), disputed: disputed.get(each.id) ?? null }));
}

async function everything(context: Context) {
  await stillMay(context);
  const facts = await planFacts(context);
  const { rows, alsoPrivate } = await rowsOf(context);
  const decisions = await decisionsIn(context, facts, rows);
  return { facts, decisions, alsoPrivate, checks: checksOf(facts, decisions, context.person.id) };
}

/** The whole picture: the family's own records, what was decided, and what would be good to settle. */
export const seePlan = guarded({ name: "see_plan", feature, kind: "read", roles }, async (context): Promise<PlanView> => {
  const { facts, decisions, alsoPrivate, checks } = await everything(context);
  return {
    me: context.person.id, currency: context.person.household.currency, ...pictureOf(facts, decisions), decisions, alsoPrivate, reviewers: facts.reviewers, sentence: openSentence(checks),
    // What a press would do stays here.
    checks: checks.map(({ key, what, why, node, weight, ask }) => ({ key, what, why, node, weight, ask })),
  };
});

const peopleIn = (decision: Decision) => {
  const all: (Who | { thing: string } | { duty: string } | undefined)[] = decision.kind === "passing" ? [...decision.to, decision.held_by, decision.after, decision.instead] : decision.kind === "acting" ? [decision.who, decision.for, decision.instead] : [decision.about, decision.to];
  return all.flatMap((each) => (each && "person" in each ? [each.person] : []));
};
const thingsIn = (decision: Decision) =>
  decision.kind === "passing" ? decision.things : decision.kind === "acting" ? [decision.paper, decision.for && "thing" in decision.for ? decision.for.thing : undefined].filter((id) => id !== undefined) : decision.about && "thing" in decision.about ? [decision.about.thing] : [];

/** Nobody can point a decision at something they may not see, or at someone who isn't here. */
async function checked({ db, person }: Context, given: Decision, before?: Decision): Promise<Decision> {
  if (!canEncrypt()) throw new NotValid("This can't be kept safely here yet. DATA_KEY needs to be set first.");
  const result = decisionShape.safeParse(given);
  if (!result.success) throw new NotValid("That couldn't be kept. Say it another way?");
  const decision = result.data;
  if (decision.kind === "passing" && !decision.things.length && !decision.rest) throw new NotValid("Say what it is first.");
  const here = new Set((await householdPeople(db, person.household.id)).map((each) => each.id));
  const already = new Set(before ? [...peopleIn(before), ...thingsIn(before)] : []);
  if (peopleIn(decision).some((id) => !here.has(id) && !already.has(id))) throw new NotFound();
  for (const id of thingsIn(decision)) if (!already.has(id) && !(await hasAccess(db, person, id, "see"))) throw new NotFound();
  return decision;
}

async function add(context: Context, given: Decision, onlyMe = false) {
  const decision = await checked(context, given);
  const [added] = await context.db
    .insert(planRecords)
    .values({ part: decision.kind, sealed: seal(decision), onlyMe, householdId: context.person.household.id, madeBy: context.person.id })
    .returning({ id: planRecords.id });
  await context.db.insert(planLevels).values({ recordId: added!.id, level: 1, by: context.person.id });
  return { id: added!.id };
}

async function planOf(context: Context, id: string, away = false) {
  const { db, person } = context;
  const [found] = await db.select().from(planRecords).where(and(eq(planRecords.id, id), eq(planRecords.householdId, person.household.id))).for("update");
  if (!found || !theirs(context, found) || (found.removedAt !== null) !== away) throw new NotFound();
  return found;
}

async function change(context: Context, id: string, given: Decision) {
  const found = await planOf(context, id);
  const before = read(found);
  // A wish is in someone's own words, so only they can change them.
  if (before.kind === "wish" && found.madeBy !== context.person.id) throw new NotValid("Those are somebody else's own words.");
  const decision = await checked(context, given, before);
  const version = found.version + 1;
  await context.db.update(planRecords).set({ part: decision.kind, sealed: seal(decision), aboutThing: null, aboutPerson: null, version, changedAt: new Date() }).where(eq(planRecords.id, id));
  return { id, version, before };
}

export const addDecision = guarded({ name: "add_decision", feature, kind: "save", secret: true, roles }, async (context, { decision, only_me }: { decision: Decision; only_me?: boolean }) => {
  await stillMay(context);
  return add(context, decision, only_me);
});

/** Two things in the picture joined by hand. What that means is worked out here. */
export const joinInPlan = guarded({ name: "join_in_plan", feature, kind: "save", secret: true, roles }, async (context, { one, other }: { one: string; other: string }) => {
  const { facts, decisions } = await everything(context);
  const meant = joined(facts, one, other);
  if (!meant) throw new NotValid("Those two don't go together. You can say it in the box instead.");
  // Joining the same thing to someone else changes their own answer. It doesn't make a second one.
  const mine = decisions.find((each) => each.mine && ((each.kind === "passing" && meant.kind === "passing" && each.things.length === 1 && each.things[0] === meant.things[0])
    || (each.kind === "acting" && meant.kind === "acting" && each.role === meant.role && JSON.stringify(each.for) === JSON.stringify(meant.for))));
  if (!mine) return { ...(await add(context, meant)), said: sentenceFor(facts, meant) };
  const next = mine.kind === "passing" && meant.kind === "passing" ? { kind: mine.kind, things: mine.things, to: meant.to, ...(mine.note ? { note: mine.note } : {}) } : meant;
  await change(context, mine.id, next);
  return { id: mine.id, was: bare(mine), said: sentenceFor(facts, next) };
});

/** Answers one question by pressing. The browser sends only which answer; what it means is worked out here. */
export const answerPlan = guarded({ name: "answer_plan", feature, kind: "save", secret: true, roles }, async (context, { key, answer }: { key: string; answer: PlanAnswer }) => {
  const { facts, decisions, checks } = await everything(context);
  const settles: Settles = checks.find((each) => each.key === key)?.settle?.(answer) ?? settleLook(facts, key, answer);
  if (!settles) throw new NotValid("That has changed since. Look at it again.");
  if ("add" in settles) return { ...(await add(context, settles.add)), said: sentenceFor(facts, settles.add) };
  const before = decisions.find((each) => each.id === settles.change)!;
  await change(context, settles.change, settles.decision);
  return { id: settles.change, was: bare(before), said: sentenceFor(facts, settles.decision) };
});

/** Puts a decision back as it was, or changes who may know of it. */
export const changeDecision = guarded({ name: "change_decision", feature, kind: "save", secret: true, roles }, async (context, { id, decision, only_me }: { id: string; decision?: Decision; only_me?: boolean }) => {
  await stillMay(context);
  const found = await planOf(context, id);
  if (only_me !== undefined) {
    // It can only be kept from the other by whoever made it.
    if (found.madeBy !== context.person.id) throw new NotFound();
    await context.db.update(planRecords).set({ onlyMe: only_me }).where(eq(planRecords.id, id));
  }
  if (decision) await change(context, id, decision);
  return { id };
});

export const removeDecision = guarded({ name: "remove_decision", feature, kind: "save", secret: true, roles }, async (context, { id }: { id: string }) => {
  await stillMay(context);
  await planOf(context, id);
  await context.db.update(planRecords).set({ removedAt: new Date() }).where(eq(planRecords.id, id));
  return { id };
});
export const bringBackDecision = guarded({ name: "bring_back_decision", feature, kind: "save", secret: true, roles }, async (context, { id }: { id: string }) => {
  await stillMay(context);
  await planOf(context, id, true);
  await context.db.update(planRecords).set({ removedAt: null }).where(eq(planRecords.id, id));
  return { id };
});

/**
 * Says how settled something is. Only a person does this, one step at a time going up. A signed paper
 * is one that is already written down, and a reviewer is one of the contacts, so nothing is typed.
 * Moving it down is allowed and remembered. The AI has no way to call it.
 */
export const setPlanLevel = guarded({ name: "set_plan_level", feature, kind: "save", secret: true, roles }, async (context, { id, level, paper, reviewer }: { id: string; level: PlanLevel; paper?: string; reviewer?: string }) => {
  await stillMay(context);
  const { db, person } = context;
  const found = await planOf(context, id);
  if (level > found.level + 1) throw new NotValid("Move it up one step at a time.");
  const facts = await planFacts(context);
  const why: Record<string, string | null> = {};
  if (level === 4 && found.level < 4) {
    const signed = facts.things.find((each) => each.id === paper && each.sort === "document_record");
    if (!signed) throw new NotValid("Press the signed paper. If it isn't here yet, write down where it is first.");
    const line = (name: string) => signed.lines.find(([label]) => label === name)?.[1] ?? null;
    if (!line("Kept")) throw new NotValid(`Nobody has written down where ${signed.name} is kept.`);
    Object.assign(why, { paper: signed.id, document_place: line("Kept"), document_date: line("Signed") ?? signed.checked });
  }
  if (level === 5) {
    const by = facts.reviewers.find((each) => each.id === reviewer);
    if (!by) throw new NotValid("Press who looked at it. They come from your contacts.");
    Object.assign(why, { reviewed_by: by.name, reviewed_on: facts.today });
  }
  await db.insert(planLevels).values({ recordId: id, level, sealed: seal(why), by: person.id });
  await db.update(planRecords).set({ level }).where(eq(planRecords.id, id));
  return { id };
});

type KeptLook = { look: PlanLook; on: string };
/**
 * Looks ahead only when someone chooses to. Nothing about it is kept, shared or mentioned anywhere,
 * unless they press "Keep this one". Then the next look at the same thing says what has changed.
 */
export const lookInPlan = guarded({ name: "look_in_plan", feature, kind: "read", roles }, async (context, { person, situation, before }: { person: string; situation: Situation; before?: PlanLook }): Promise<PlanLook & { since: LookSince | null; keptOn: string | null }> => {
  const { facts, decisions } = await everything(context);
  if (!facts.people.some((each) => each.id === person && each.role !== "child")) throw new NotFound();
  const look = lookAhead(facts, decisions, person, situation);
  const kept = (await keptLooks(context)).find(({ look: one }) => one.person === person && one.situation === situation);
  const on = kept ? dayInWords(kept.on, facts.today) : null;
  return { ...look, keptOn: on, since: before ? since(before, look) : kept ? since(kept.look, look, on) : null };
});

async function keptLooks({ db, person }: Context): Promise<KeptLook[]> {
  const found = await db.select().from(planLooks).where(eq(planLooks.madeBy, person.id)).orderBy(desc(planLooks.at)).limit(limits().planLooksToKeep);
  return found.map((each) => unseal(each.sealed) as KeptLook);
}

export const keepLook = guarded({ name: "keep_look", feature, kind: "save", secret: true, roles }, async (context, { person, situation }: { person: string; situation: Situation }) => {
  if (!canEncrypt()) throw new NotValid("This can't be kept safely here yet. DATA_KEY needs to be set first.");
  const { facts, decisions } = await everything(context);
  if (!facts.people.some((each) => each.id === person && each.role !== "child")) throw new NotFound();
  const { db } = context;
  await db.insert(planLooks).values({ householdId: context.person.household.id, madeBy: context.person.id, sealed: seal({ look: lookAhead(facts, decisions, person, situation), on: facts.today } satisfies KeptLook) });
  const recent = await db.select({ id: planLooks.id }).from(planLooks).where(eq(planLooks.madeBy, context.person.id)).orderBy(desc(planLooks.at)).limit(limits().planLooksToKeep);
  await db.delete(planLooks).where(and(eq(planLooks.madeBy, context.person.id), notInArray(planLooks.id, recent.map((each) => each.id))));
  return {};
});

/** Rewrites what was kept when planning had six parts. Reading understands both, so this can run at any time. */
export async function convertEarlierPlans(db?: Database) {
  const on = db ?? (await database());
  const found = await on.select().from(planRecords).where(notInArray(planRecords.part, ["passing", "acting", "wish"]));
  for (const row of found) {
    const decision = read(row);
    await on.update(planRecords).set({ part: decision.kind, sealed: seal(decision), aboutThing: null, aboutPerson: null }).where(eq(planRecords.id, row.id));
  }
  return { converted: found.length };
}
