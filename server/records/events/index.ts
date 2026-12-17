import { and, eq, sql } from "drizzle-orm";
import { limits } from "@/config/limits";
import { createThing, guarded, type Context } from "@/server/permissions/guard";
import { NotFound, NotValid } from "@/server/permissions/refusals";
import type { Share } from "@/server/permissions/sharing";
import { things } from "@/server/permissions/things";
import { index } from "@/server/search/entries";
import { dayInWords, daysOf, todayIn, type Period } from "@/shared/days";
import { daysBetween, daysItFallsOn, addDays, repeatInWords, type RepeatRule } from "@/shared/repeat";
import { events } from "./tables";

const feature = "events";

export type NewEvent = {
  name: string;
  date: string;
  kind?: "event" | "birthday" | "anniversary" | "appointment";
  until?: string | null;
  time?: string | null;
  place?: string | null;
  note?: string | null;
  repeats?: RepeatRule | null;
  share_with?: Share[];
};

function clean({ name, date, kind = "event", until, time, place, note, repeats }: NewEvent) {
  const words = name.trim();
  if (!words) throw new NotValid("Say what it is first.");
  if (until && until < date) throw new NotValid("It can't end before it starts.");
  if (repeats && until && until !== date) throw new NotValid("Something that repeats can only last one day.");
  return {
    name: words,
    kind,
    date,
    until: until && until !== date ? until : null,
    time: time?.trim() || null,
    place: place?.trim() || null,
    note: note?.trim() || null,
    // Birthdays and anniversaries come round every year without being told to.
    repeats: repeats ?? (kind === "birthday" || kind === "anniversary" ? { every: "year" as const } : null),
  };
}

export const addEvent = guarded(
  {
    name: "add_event",
    feature,
    kind: "save",
    begins: {
      what: (input: NewEvent) => `add "${input.name}" to the calendar`,
    },
  },
  async (context, input) => {
    const event = clean(input);
    const id = await createThing(context, "event", input.share_with);
    const [added] = await context.db.insert(events).values({ id, ...event }).returning({ id: events.id, version: events.version });
    await index(context, { id, kind: "event", title: event.name, words: [event.place, event.note] });
    return added!;
  },
);

/** Every day something happens in a period, soonest first. Something that repeats has a row each time. */
export const eventsIn = guarded(
  { name: "see_events", feature, kind: "read" },
  async ({ db, person, mayUse }, { period }: { period?: Period }) => {
    const today = todayIn(person.household.timeZone);
    const { from, to } = daysOf(period ?? "next_30_days", today);
    const found = await db
      .select({ event: events, owner: things.ownerId })
      .from(events)
      .innerJoin(things, eq(things.id, events.id))
      .where(and(mayUse(events.id, "see"), sql`${events.date} <= ${to}`, sql`(${events.repeats} is not null or coalesce(${events.until}, ${events.date}) >= ${from})`))
      .limit(limits().rowsPerQuery);
    return found
      .flatMap(({ event, owner }) => {
        const days = event.until
          ? [event.date < from ? from : event.date]
          : daysItFallsOn(event.date, event.repeats, from, to);
        return days.map((day) => ({
          id: event.id,
          name: event.name,
          kind: event.kind,
          date: day,
          day: event.until ? `${dayInWords(event.date, today)} to ${dayInWords(event.until, today)}` : dayInWords(day, today),
          time: event.time,
          place: event.place,
          note: event.note,
          days_away: Math.max(0, daysBetween(today, day)),
          // How old someone turns, when the year they were born is known.
          years: event.kind === "birthday" || event.kind === "anniversary" ? Number(day.slice(0, 4)) - Number(event.date.slice(0, 4)) : null,
          repeats: repeatInWords(event.repeats),
          mine: owner === person.id,
          version: event.version,
        }));
      })
      .sort((a, b) => a.date.localeCompare(b.date) || (a.time ?? "").localeCompare(b.time ?? ""))
      .slice(0, limits().rowsPerQuery);
  },
);

/** Dates that have passed and this person may see, for the family's history. A birthday counts once, on the day they were born. */
export async function datesPast({ db, person, mayUse }: Context) {
  const found = await db
    .select({ id: events.id, name: events.name, kind: events.kind, date: events.date, place: events.place, note: events.note })
    .from(events)
    .where(and(mayUse(events.id, "see"), sql`${events.date} < ${todayIn(person.household.timeZone)}`))
    .limit(limits().rowsPerQuery);
  return found.filter((each) => each.kind !== "appointment");
}

export const changeEvent = guarded(
  {
    name: "change_event",
    feature,
    kind: "save",
    touches: async (input: { id: string } & Partial<NewEvent>) => ({ id: input.id, access: "change" }),
  },
  async (context, { id, ...given }) => {
    const { db, expectVersion } = context;
    const [event] = await db.select().from(events).where(eq(events.id, id)).for("update");
    if (!event) throw new NotFound();
    expectVersion(id, event.version);
    const next = clean({ ...event, ...Object.fromEntries(Object.entries(given).filter(([, value]) => value !== undefined)) });
    const version = event.version + 1;
    await db.update(events).set({ ...next, version, changedAt: new Date() }).where(eq(events.id, id));
    await index(context, { id, kind: "event", title: next.name, words: [next.place, next.note] });
    return { id, version };
  },
);

/** Whole days with nothing on, for a set of people's events this person may see. */
export const freeDays = guarded(
  { name: "see_free_days", feature, kind: "read" },
  async ({ db, person, mayUse }, { period }: { period?: Period }) => {
    const today = todayIn(person.household.timeZone);
    const { from, to } = daysOf(period ?? "next_30_days", today);
    const found = await db.select().from(events).where(mayUse(events.id, "see")).limit(limits().rowsPerQuery);
    const busy = new Set(
      found
        .filter((event) => event.kind !== "birthday" && event.kind !== "anniversary")
        .flatMap((event) =>
          event.until
            ? daysItFallsOn(event.date, { every: "day", until: event.until }, from, to)
            : daysItFallsOn(event.date, event.repeats, from, to),
        ),
    );
    const start = from < today ? today : from;
    const days = daysBetween(start, to) + 1;
    return Array.from({ length: Math.max(0, days) }, (_, count) => addDays(start, count))
      .filter((date) => !busy.has(date))
      .map((date) => ({ date, day: dayInWords(date, today) }));
  },
);
