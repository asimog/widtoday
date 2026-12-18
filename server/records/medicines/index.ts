import { and, eq, gte, inArray, lte } from "drizzle-orm";
import { limits } from "@/config/limits";
import { householdPeople, namesOf } from "@/server/people";
import { createThing, guarded, type Context } from "@/server/permissions/guard";
import { NotFound, NotValid } from "@/server/permissions/refusals";
import type { Share } from "@/server/permissions/sharing";
import { canEncrypt, seal, unseal } from "@/server/platform/secrets";
import { index } from "@/server/search/entries";
import { dayInWords, nowIn } from "@/shared/days";
import { daysBetween, daysItFallsOn, type RepeatRule } from "@/shared/repeat";
import { doses, medicines } from "./tables";

const feature = "medicines";

/** What was recorded, in the words of whoever recorded it. The AI never writes any of this. */
export type Written = {
  dose: string;
  how?: string | null;
  with_food?: "with" | "without" | "either" | null;
  prescribed_by?: string | null;
  prescribed_on?: string | null;
};
export type NewMedicine = Written & {
  name: string;
  person?: string | null;
  times: string[];
  from?: string | null;
  repeats?: RepeatRule | null;
  left?: number | null;
  refill_at?: number | null;
  share_with?: Share[];
};
type Medicine = typeof medicines.$inferSelect;
type Kept = Written & { name: string };
const read = (medicine: Medicine) => unseal(medicine.sealed) as Kept;

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const minutes = (text: string) => Number(text.slice(0, 2)) * 60 + Number(text.slice(3));

function cleanTimes(times: string[]) {
  const found = [...new Set(times.map((time) => time.trim()).filter(Boolean))].sort();
  if (!found.length) throw new NotValid("Say what time to take it.");
  if (found.some((time) => !TIME.test(time))) throw new NotValid("Write each time like 08:00.");
  return found;
}

export const addMedicine = guarded(
  { name: "add_medicine", feature, kind: "save", begins: { what: () => "keep a record of a medicine" } },
  async (context, input: NewMedicine) => {
    const { db, person } = context;
    if (!canEncrypt()) throw new NotValid("Medicines can't be kept safely here yet. The person who runs this home needs to set that up.");
    const [name, dose] = [input.name.trim(), input.dose.trim()];
    if (!name) throw new NotValid("Say which medicine it is.");
    if (!dose) throw new NotValid("Say how much to take, as it was prescribed.");
    const forPerson = input.person || person.id;
    if (!(await householdPeople(db, person.household.id)).some((each) => each.id === forPerson)) throw new NotFound();
    const times = cleanTimes(input.times);
    // Whoever it is for can always see it and say what they took.
    const shareWith: Share[] = (input.share_with ?? []).filter((share) => share.person !== forPerson);
    if (forPerson !== person.id) shareWith.push({ person: forPerson, can: "add" });
    const id = await createThing(context, "medicine", shareWith);
    const kept: Kept = {
      name, dose, how: input.how, with_food: input.with_food, prescribed_by: input.prescribed_by, prescribed_on: input.prescribed_on,
    };
    await db.insert(medicines).values({
      id,
      forPerson,
      sealed: seal(kept),
      times,
      from: input.from || nowIn(person.household.timeZone).date,
      repeats: input.repeats ?? { every: "day" },
      left: input.left,
      refillAt: input.refill_at,
    });
    await index(context, { id, kind: "medicine", title: name });
    return { id };
  },
);

const shownTo = ({ db, mayUse }: Context) =>
  db.select().from(medicines).where(mayUse(medicines.id, "see")).limit(limits().rowsPerQuery);

/** Who takes which medicine, and when, for working out who gives it. Never the dose. */
export async function medicineTimes(context: Context) {
  const found = await shownTo(context);
  return found.filter((each) => !each.stopped).map((each) => ({ id: each.id, name: read(each).name, forPerson: each.forPerson, times: each.times }));
}

export const listMedicines = guarded({ name: "see_medicines", feature, kind: "read" }, async (context) => {
  const found = await shownTo(context);
  const today = nowIn(context.person.household.timeZone).date;
  const names = await namesOf(context.db, found.flatMap((each) => [each.forPerson, each.checkedBy ?? []].flat()));
  return found.map((each) => ({
    ...read(each),
    id: each.id,
    who: names.get(each.forPerson) ?? "",
    mine: each.forPerson === context.person.id,
    times: each.times,
    left: each.left,
    low: each.left !== null && each.refillAt !== null && each.left <= each.refillAt,
    stopped: each.stopped,
    checked: each.checkedBy
      ? `Checked by ${names.get(each.checkedBy) ?? ""}, ${dayInWords(nowIn(context.person.household.timeZone, each.checkedAt!).date, today).replace(/^[TY]/, (first) => first.toLowerCase())}`
      : "Not checked yet",
    version: each.version,
  }));
});

export type DoseState = "to_come" | "due" | "taken" | "skipped" | "late" | "not_confirmed";

/** Every dose between two days, with what was said about it. One nobody confirmed is never shown as taken. */
export async function dosesBetween(context: Context, from: string, to: string, now: { date: string; time: string }) {
  const found = (await shownTo(context)).filter((each) => !each.stopped);
  if (!found.length) return [];
  const said = await context.db
    .select()
    .from(doses)
    .where(and(inArray(doses.medicineId, found.map((each) => each.id)), gte(doses.day, from), lte(doses.day, to)));
  const answers = new Map(said.map((each) => [`${each.medicineId} ${each.day} ${each.time}`, each]));
  const names = await namesOf(context.db, found.map((each) => each.forPerson));
  return found
    .flatMap((medicine) => {
      const { name, dose, how, with_food } = read(medicine);
      return daysItFallsOn(medicine.from, medicine.repeats, from, to).flatMap((day) =>
        medicine.times.map((time) => {
          const answer = answers.get(`${medicine.id} ${day} ${time}`);
          const past = `${day} ${time}` <= `${now.date} ${now.time}`;
          const state: DoseState = answer
            ? answer.answer === "skipped" ? "skipped" : answer.late ? "late" : "taken"
            : !past ? "to_come" : day < now.date ? "not_confirmed" : "due";
          return {
            id: medicine.id, name, dose, how: how ?? "", with_food: with_food ?? "either",
            date: day, time, state, who: names.get(medicine.forPerson) ?? "", mine: medicine.forPerson === context.person.id,
          };
        }),
      );
    })
    .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));
}

export const dosesToday = guarded({ name: "see_doses", feature, kind: "read" }, async (context) => {
  const now = nowIn(context.person.household.timeZone);
  return dosesBetween(context, now.date, now.date, now);
});

type Said = { id: string; date: string; time: string; answer: "taken" | "skipped" };

/** The person says whether they took it. Nothing ever says it for them, and a late answer is kept as late. */
export const markDose = guarded(
  { name: "mark_dose", feature, kind: "save", touches: async (input: Said) => ({ id: input.id, access: "add" }) },
  async ({ db, person }, { id, date, time, answer }) => {
    const [medicine] = await db.select().from(medicines).where(eq(medicines.id, id)).for("update");
    if (!medicine || !medicine.times.includes(time) || !daysItFallsOn(medicine.from, medicine.repeats, date, date).length) throw new NotFound();
    const now = nowIn(person.household.timeZone);
    if (date > now.date) throw new NotValid("It's too early to say that one.");
    const late = daysBetween(date, now.date) * 24 * 60 + minutes(now.time) - minutes(time) > limits().doseLateMinutes;
    const [before] = await db.select().from(doses).where(and(eq(doses.medicineId, id), eq(doses.day, date), eq(doses.time, time)));
    const values = { answer, late, by: person.id, at: new Date() };
    await db
      .insert(doses)
      .values({ medicineId: id, day: date, time, ...values })
      .onConflictDoUpdate({ target: [doses.medicineId, doses.day, doses.time], set: values });
    const used = (answer === "taken" ? 1 : 0) - (before?.answer === "taken" ? 1 : 0);
    if (medicine.left !== null && used) {
      await db.update(medicines).set({ left: Math.max(0, medicine.left - used) }).where(eq(medicines.id, id));
    }
    return { id };
  },
);

/** A named person says the record matches what was prescribed. Reminders run either way. */
export const checkMedicine = guarded(
  { name: "check_medicine", feature, kind: "save", touches: async (input: { id: string }) => ({ id: input.id, access: "see" }) },
  async ({ db, person }, { id }) => {
    if (person.role === "child") throw new NotValid("Ask a grown-up to check this.");
    await db.update(medicines).set({ checkedBy: person.id, checkedAt: new Date() }).where(eq(medicines.id, id));
    return { id };
  },
);

type Change = { id: string; stopped?: boolean } & Partial<NewMedicine>;

/** Changes what was recorded. It goes back to not checked, because it is no longer what was checked. */
export const changeMedicine = guarded(
  { name: "change_medicine", feature, kind: "save", touches: async (input: Change) => ({ id: input.id, access: "change" }) },
  async (context, { id, ...given }) => {
    const { db, expectVersion } = context;
    const [medicine] = await db.select().from(medicines).where(eq(medicines.id, id)).for("update");
    if (!medicine) throw new NotFound();
    expectVersion(id, medicine.version);
    const before = read(medicine);
    const kept: Kept = {
      name: (given.name ?? before.name).trim(),
      dose: (given.dose ?? before.dose).trim(),
      how: given.how ?? before.how,
      with_food: given.with_food ?? before.with_food,
      prescribed_by: given.prescribed_by ?? before.prescribed_by,
      prescribed_on: given.prescribed_on ?? before.prescribed_on,
    };
    if (!kept.name || !kept.dose) throw new NotValid("It needs a name and how much to take.");
    const times = given.times ? cleanTimes(given.times) : medicine.times;
    const same =
      (Object.keys(kept) as (keyof Kept)[]).every((key) => (kept[key] ?? null) === (before[key] ?? null)) &&
      times.join() === medicine.times.join() &&
      !given.repeats;
    const version = medicine.version + 1;
    await db
      .update(medicines)
      .set({
        sealed: seal(kept),
        times,
        repeats: given.repeats ?? medicine.repeats,
        left: given.left ?? medicine.left,
        refillAt: given.refill_at ?? medicine.refillAt,
        stopped: given.stopped ?? medicine.stopped,
        ...(same ? {} : { checkedBy: null, checkedAt: null }),
        version,
        changedAt: new Date(),
      })
      .where(eq(medicines.id, id));
    await index(context, { id, kind: "medicine", title: kept.name });
    return { id, version };
  },
);
