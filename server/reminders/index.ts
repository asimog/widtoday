import { and, eq, lt, sql } from "drizzle-orm";
import { limits } from "@/config/limits";
import { householdPeople, namesOf } from "@/server/people";
import { database } from "@/server/platform/database";
import { createThing, featuresFor, guarded, type Context } from "@/server/permissions/guard";
import { NotFound, NotValid } from "@/server/permissions/refusals";
import { things } from "@/server/permissions/things";
import { unanswered } from "@/server/records/checkins";
import { dosesBetween, listMedicines } from "@/server/records/medicines";
import { tasksDueFor } from "@/server/records/tasks";
import { index } from "@/server/search/entries";
import { dayInWords, nowIn } from "@/shared/days";
import type { DueItem } from "@/shared/reminders";
import { addDays, daysItFallsOn, repeatInWords, type RepeatRule } from "@/shared/repeat";
import { dealtWith, reminders } from "./tables";

const feature = "reminders";
export type NewReminder = { text: string; person?: string | null; date?: string | null; time?: string | null; repeats?: RepeatRule | null };

/** Sets a reminder, for oneself or for someone else. Whoever it is for sees who set it. */
export const addReminder = guarded(
  {
    name: "add_reminder",
    feature,
    kind: "save",
    begins: {
      what: (input: NewReminder) => `set a reminder: "${input.text}"`,
      affects: (input) => (input.person ? [input.person] : []),
    },
  },
  async (context, input) => {
    const { db, person } = context;
    const text = input.text.trim();
    if (!text) throw new NotValid("Say what to be reminded of first.");
    const time = input.time?.trim() || null;
    if (time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) throw new NotValid("Write the time like 17:30.");
    const forPerson = input.person || person.id;
    const other = forPerson !== person.id;
    if (other && person.role === "child") throw new NotValid("Ask a grown-up to remind other people.");
    if (!(await householdPeople(db, person.household.id)).some((each) => each.id === forPerson)) throw new NotFound();
    const id = await createThing(context, "reminder", other ? [{ person: forPerson, can: "see" }] : []);
    await db
      .insert(reminders)
      .values({ id, text, forPerson, date: input.date || nowIn(person.household.timeZone).date, time, repeats: input.repeats });
    await index(context, { id, kind: "reminder", title: text });
    return { id };
  },
);

const mineOrSet = ({ db, mayUse }: Context) =>
  db
    .select({ reminder: reminders, owner: things.ownerId })
    .from(reminders)
    .innerJoin(things, eq(things.id, reminders.id))
    .where(mayUse(reminders.id, "see"))
    .limit(limits().rowsPerQuery);

/** The reminders set by or for this person, with when each is next. */
export const listReminders = guarded({ name: "see_reminders", feature, kind: "read" }, async (context) => {
  const { db, person } = context;
  const today = nowIn(person.household.timeZone).date;
  const found = await mineOrSet(context);
  const names = await namesOf(db, found.flatMap((each) => [each.reminder.forPerson, each.owner]));
  return found
    .flatMap(({ reminder, owner }) => {
      const next = daysItFallsOn(reminder.date, reminder.repeats, today, addDays(today, 366))[0];
      if (!next) return [];
      return [
        {
          id: reminder.id,
          text: reminder.text,
          who: names.get(reminder.forPerson) ?? "",
          set_by: names.get(owner) ?? "",
          date: next,
          day: dayInWords(next, today),
          time: reminder.time ?? "",
          repeats: repeatInWords(reminder.repeats),
          mine: reminder.forPerson === person.id,
          may_remove: owner === person.id,
          version: reminder.version,
        },
      ];
    })
    .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));
});

/**
 * Everything that has come due and hasn't been dealt with, at its original time, and what comes next
 * today. It is worked out from the records each time and saves nothing, so doing it twice is safe.
 */
export const whatIsDue = guarded({ name: "see_due", feature: "household", kind: "read" }, async (context) => {
  const { db, person } = context;
  const now = nowIn(person.household.timeZone);
  const from = addDays(now.date, -limits().catchUpDays);
  const has = new Set(
    (await featuresFor(db, person)).filter((each) => each.answer !== "off" || !each.chosen).map((each) => each.id),
  );
  const items: DueItem[] = [];
  const add = (item: Omit<DueItem, "key" | "late" | "day"> & { key?: string }) =>
    items.push({
      ...item,
      key: item.key ?? `${item.kind} ${item.id} ${item.date} ${item.time}`.trim(),
      day: dayInWords(item.date, now.date),
      late: `${item.date} ${item.time || "00:00"}` <= `${now.date} ${now.time}`,
    });

  if (has.has("reminders")) {
    const found = (await mineOrSet(context)).filter((each) => each.reminder.forPerson === person.id);
    const names = await namesOf(db, found.map((each) => each.owner));
    for (const { reminder, owner } of found) {
      for (const date of daysItFallsOn(reminder.date, reminder.repeats, from, now.date)) {
        const note = owner === person.id ? "" : `From ${names.get(owner) ?? ""}`;
        add({ kind: "reminder", id: reminder.id, title: reminder.text, note, date, time: reminder.time ?? "" });
      }
    }
  }
  if (has.has("medicines")) {
    for (const dose of await dosesBetween(context, from, now.date, now)) {
      if (!dose.mine || !["due", "not_confirmed", "to_come"].includes(dose.state)) continue;
      add({ kind: "medicine", id: dose.id, title: dose.name, note: [dose.dose, dose.how].filter(Boolean).join(". "), date: dose.date, time: dose.time });
    }
    for (const medicine of await listMedicines.inside(context, {})) {
      if (!medicine.low || medicine.stopped) continue;
      add({
        kind: "refill", id: medicine.id, title: `${medicine.name} is running low`, note: `${medicine.left} left`,
        date: now.date, time: "", key: `refill ${medicine.id} ${medicine.left}`,
      });
    }
  }
  if (has.has("checkins")) {
    for (const each of await unanswered(context, from, now)) {
      add({ kind: "checkin", id: each.id, title: each.mine ? "How are you today?" : `${each.who} hasn't checked in`, note: "", date: each.date, time: each.time });
    }
  }
  if (has.has("tasks")) {
    for (const task of await tasksDueFor(context, from, now.date)) {
      add({ kind: "task", id: task.id, title: task.name, note: "", date: task.date, time: "" });
    }
  }

  const done = new Set(
    (await db.select({ key: dealtWith.key }).from(dealtWith).where(eq(dealtWith.personId, person.id))).map((each) => each.key),
  );
  const open = items
    .filter((item) => !done.has(item.key))
    .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));
  return { now, missed: open.filter((item) => item.late), coming: open.filter((item) => !item.late) };
});

/** Puts something in the catch-up list aside. A dose or a check-in stays recorded as not confirmed. */
export const dealWith = guarded(
  { name: "deal_with", feature: "household", kind: "save" },
  async ({ db, person }, { key }: { key: string }) => {
    await db.insert(dealtWith).values({ personId: person.id, key }).onConflictDoNothing();
    return {};
  },
);

/** Part of the daily tidy: marks older than the catch-up list goes back can never be needed again. */
export async function tidyReminders() {
  const gone = await (await database())
    .delete(dealtWith)
    .where(and(lt(dealtWith.at, sql`now() - make_interval(days => ${limits().catchUpDays * 2 + 7})`)))
    .returning({ key: dealtWith.key });
  return { removed: gone.length };
}
