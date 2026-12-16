import { and, asc, desc, eq, gte, isNull, lte } from "drizzle-orm";
import { limits } from "@/config/limits";
import type { Database } from "@/server/platform/database";
import { createThing, guarded } from "@/server/permissions/guard";
import { NotFound, NotValid } from "@/server/permissions/refusals";
import { BUILT_IN_FIELDS, readValue, startOf, type Period, type TrackerField, type TrackerValue } from "@/shared/trackers";
import { trackerEntries, trackers } from "./tables";

/** Today where the household lives. */
const today = (timeZone: string) => new Intl.DateTimeFormat("en-CA", { timeZone }).format(new Date());

/** A date the way people say it: Today, Yesterday, 3 Dec, or 3 Dec 2025. */
function dayInWords(date: string, now: string) {
  const at = (text: string) => Date.parse(`${text}T00:00:00Z`);
  const ago = (at(now) - at(date)) / 86_400_000;
  if (ago === 0) return "Today";
  if (ago === 1) return "Yesterday";
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "UTC",
    day: "numeric",
    month: "short",
    ...(date.slice(0, 4) === now.slice(0, 4) ? {} : { year: "numeric" }),
  }).format(at(date));
}

export const myTrackers = guarded(
  { name: "see_trackers", feature: "trackers", kind: "read" },
  ({ db, mayUse }) =>
    db
      .select({ id: trackers.id, name: trackers.name, fields: trackers.fields })
      .from(trackers)
      .where(mayUse(trackers.id, "see"))
      .orderBy(asc(trackers.name))
      .limit(limits().rowsPerQuery),
);

type NewTracker = {
  name: string;
  fields: TrackerField[];
  share_with?: { person: string; can: "see" | "add" }[];
};

export const createTracker = guarded(
  {
    name: "create_tracker",
    feature: "trackers",
    kind: "save",
    begins: {
      what: (input: NewTracker) => `make a tracker called "${input.name}"`,
      affects: (input) => (input.share_with ?? []).map((share) => share.person),
    },
  },
  async (context, input) => {
    // Every entry has a date already, so a field asking for it again adds nothing.
    const fields = input.fields.filter((field) => !BUILT_IN_FIELDS.includes(field.key));
    if (!fields.length) throw new NotValid("A tracker needs at least one thing to record besides the date.");
    if (new Set(fields.map((field) => field.key)).size !== fields.length) {
      throw new NotValid("Two things to record have the same name.");
    }
    const id = await createThing(context, "tracker", input.share_with);
    await context.db.insert(trackers).values({ id, name: input.name.trim(), fields });
    return { id, name: input.name.trim(), fields };
  },
);

async function fieldsOf(db: Database, tracker: string) {
  const [found] = await db.select({ fields: trackers.fields }).from(trackers).where(eq(trackers.id, tracker));
  if (!found) throw new NotFound();
  return found.fields;
}

export const entriesOfTracker = guarded(
  {
    name: "see_tracker",
    feature: "trackers",
    kind: "read",
    touches: async (input: { tracker: string; period?: Period }) => ({ id: input.tracker, access: "see" }),
  },
  async ({ db, person }, { tracker, period }) => {
    const now = today(person.household.timeZone);
    const fields = await fieldsOf(db, tracker);
    const entries = await db
      .select()
      .from(trackerEntries)
      .where(
        and(
          eq(trackerEntries.trackerId, tracker),
          isNull(trackerEntries.deletedAt),
          period && gte(trackerEntries.date, startOf(period, now)),
          period && lte(trackerEntries.date, now),
        ),
      )
      .orderBy(desc(trackerEntries.date), desc(trackerEntries.createdAt))
      .limit(limits().rowsPerQuery);
    return entries.map((entry) => ({
      ...Object.fromEntries(fields.map(({ key }) => [key, entry.values[key] ?? null])),
      id: entry.id,
      date: entry.date,
      day: dayInWords(entry.date, now),
      version: entry.version,
    }));
  },
);

export const addEntry = guarded(
  {
    name: "add_tracker_entry",
    feature: "trackers",
    kind: "save",
    touches: async (input: { tracker: string; date?: string | null; values: Record<string, unknown> }) => ({
      id: input.tracker,
      access: "add",
    }),
  },
  async ({ db, person }, input) => {
    const fields = await fieldsOf(db, input.tracker);
    const unknown = Object.keys(input.values).find((key) => !fields.some((field) => field.key === key));
    if (unknown) throw new NotValid(`This tracker doesn't record "${unknown}".`);

    const values: Record<string, TrackerValue> = {};
    for (const field of fields) {
      const value = readValue(field, input.values[field.key]);
      if (value === undefined) throw new NotValid(`${field.label} isn't a ${field.type.replace("_", " or ")}.`);
      if (value === null && field.required) throw new NotValid(`${field.label} is missing.`);
      values[field.key] = value;
    }
    if (Object.values(values).every((value) => value === null)) throw new NotValid("Fill something in first.");

    const date = readValue({ key: "date", label: "Date", type: "date" }, input.date);
    if (date === undefined) throw new NotValid("That date can't be read.");
    const [entry] = await db
      .insert(trackerEntries)
      .values({
        trackerId: input.tracker,
        date: (date as string | null) ?? today(person.household.timeZone),
        values,
        addedBy: person.id,
      })
      .returning({ id: trackerEntries.id, version: trackerEntries.version });
    return entry!;
  },
);

export const removeEntry = guarded(
  {
    name: "remove_tracker_entry",
    feature: "trackers",
    kind: "save",
    touches: async (input: { id: string }, db) => {
      const [entry] = await db
        .select({ tracker: trackerEntries.trackerId })
        .from(trackerEntries)
        .where(and(eq(trackerEntries.id, input.id), isNull(trackerEntries.deletedAt)));
      return entry ? { id: entry.tracker, access: "add" } : null;
    },
  },
  async ({ db, expectVersion }, { id }) => {
    const [entry] = await db.select().from(trackerEntries).where(eq(trackerEntries.id, id)).for("update");
    if (!entry || entry.deletedAt) throw new NotFound();
    expectVersion(id, entry.version);
    await db
      .update(trackerEntries)
      .set({ deletedAt: new Date(), changedAt: new Date(), version: entry.version + 1 })
      .where(eq(trackerEntries.id, id));
    return { id };
  },
);
