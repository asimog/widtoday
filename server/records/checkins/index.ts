import { desc, eq, inArray } from "drizzle-orm";
import { limits } from "@/config/limits";
import { householdPeople, namesOf } from "@/server/people";
import { createThing, guarded, hasAccess, shareIfNeeded, sharedWith, type Context } from "@/server/permissions/guard";
import { NotFound, NotValid } from "@/server/permissions/refusals";
import { things } from "@/server/permissions/things";
import { nowIn } from "@/shared/days";
import { addDays } from "@/shared/repeat";
import { checkinPlans, checkins } from "./tables";

const feature = "checkins";
type Feeling = (typeof checkins.$inferSelect)["feeling"];

const mine = async ({ db, person }: Context) =>
  (await db.select().from(checkinPlans).where(eq(checkinPlans.personId, person.id)))[0];

/** The person decides when they are asked, who sees the answer, and whether anyone is told if they don't. */
export const planCheckin = guarded(
  { name: "plan_checkin", feature, kind: "save", begins: { what: () => "start a daily check-in" } },
  async (context, input: { time: string; seen_by: string[]; tell_if_missed?: boolean }) => {
    const { db, person } = context;
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(input.time)) throw new NotValid("Write the time like 09:00.");
    const known = new Set((await householdPeople(db, person.household.id)).map((each) => each.id));
    if (input.seen_by.some((id) => !known.has(id))) throw new NotFound();
    const before = await mine(context);
    const plan = { time: input.time, tellIfMissed: input.tell_if_missed ?? false };
    if (before) {
      await db.update(checkinPlans).set(plan).where(eq(checkinPlans.id, before.id));
      // Put away earlier, and started again now.
      await db.update(things).set({ deletedAt: null }).where(eq(things.id, before.id));
      for (const id of input.seen_by) await shareIfNeeded(context, before.id, id, "see");
      return { id: before.id };
    }
    const id = await createThing(context, "check-in", input.seen_by.map((each) => ({ person: each, can: "see" as const })));
    await db.insert(checkinPlans).values({ id, personId: person.id, startedOn: nowIn(person.household.timeZone).date, ...plan });
    return { id };
  },
);

export const checkIn = guarded(
  { name: "check_in", feature, kind: "save" },
  async (context, input: { feeling: Feeling; note?: string | null; recording?: string | null }) => {
    const { db, person } = context;
    const plan = await mine(context);
    if (!plan) throw new NotValid("Choose a time for your check-in first.");
    if (input.recording) {
      if (!(await hasAccess(db, person, input.recording, "own"))) throw new NotFound();
      for (const other of await sharedWith(context, plan.id)) await shareIfNeeded(context, input.recording, other, "see");
    }
    const values = { feeling: input.feeling, note: input.note?.trim() || null, recording: input.recording ?? null, at: new Date() };
    await db
      .insert(checkins)
      .values({ planId: plan.id, day: nowIn(person.household.timeZone).date, ...values })
      .onConflictDoUpdate({ target: [checkins.planId, checkins.day], set: values });
    return { id: plan.id };
  },
);

/** The check-ins this person may see: their own, and those of people who chose to share theirs. */
export const seeCheckins = guarded({ name: "see_checkins", feature, kind: "read" }, async ({ db, person, mayUse }) => {
  const plans = await db.select().from(checkinPlans).where(mayUse(checkinPlans.id, "see")).limit(limits().rowsPerQuery);
  if (!plans.length) return [];
  const names = await namesOf(db, plans.map((plan) => plan.personId));
  const answers = await db
    .select()
    .from(checkins)
    .where(inArray(checkins.planId, plans.map((plan) => plan.id)))
    .orderBy(desc(checkins.day))
    .limit(limits().rowsPerQuery);
  const today = nowIn(person.household.timeZone).date;
  return plans.map((plan) => {
    const last = answers.find((each) => each.planId === plan.id);
    return {
      id: plan.id,
      who: names.get(plan.personId) ?? "",
      mine: plan.personId === person.id,
      time: plan.time,
      today: last?.day === today,
      feeling: last?.feeling ?? "",
      note: last?.note ?? "",
      recording: last?.recording ?? null,
      date: last?.day ?? "",
    };
  });
});

/** Check-ins nobody answered, for those the person chose to tell, and for the person themselves today. */
export async function unanswered({ db, person, mayUse }: Context, from: string, now: { date: string; time: string }) {
  const plans = await db.select().from(checkinPlans).where(mayUse(checkinPlans.id, "see"));
  const told = plans.filter((plan) => plan.personId === person.id || plan.tellIfMissed);
  if (!told.length) return [];
  const answers = await db.select().from(checkins).where(inArray(checkins.planId, told.map((plan) => plan.id)));
  const done = new Set(answers.map((each) => `${each.planId} ${each.day}`));
  const names = await namesOf(db, told.map((plan) => plan.personId));
  const missed = [];
  for (const plan of told) {
    const own = plan.personId === person.id;
    // They are only asked about today. Nobody is made to explain yesterday.
    const first = own ? now.date : from < plan.startedOn ? plan.startedOn : from;
    for (let day = first; day <= now.date; day = addDays(day, 1)) {
      if (`${day} ${plan.time}` > `${now.date} ${now.time}` || done.has(`${plan.id} ${day}`)) continue;
      missed.push({ id: plan.id, who: names.get(plan.personId) ?? "", mine: own, date: day, time: plan.time });
    }
  }
  return missed;
}
