import { date, index, integer, jsonb, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { people } from "@/server/people/tables";
import { things } from "@/server/permissions/tables";
import type { TrackerField, TrackerValue } from "@/shared/trackers";

const when = (name: string) => timestamp(name, { withTimezone: true });

export const trackers = pgTable("trackers", {
  id: uuid().primaryKey().references(() => things.id),
  name: text().notNull(),
  /** What each entry records. New kinds of tracking are new rows here, never new code. */
  fields: jsonb().$type<TrackerField[]>().notNull(),
  version: integer().notNull().default(1),
  changedAt: when("changed_at").notNull().defaultNow(),
}).enableRLS();

export const trackerEntries = pgTable(
  "tracker_entries",
  {
    id: uuid().primaryKey().defaultRandom(),
    trackerId: uuid("tracker_id").notNull().references(() => trackers.id),
    date: date({ mode: "string" }).notNull(),
    values: jsonb().$type<Record<string, TrackerValue>>().notNull(),
    version: integer().notNull().default(1),
    source: text({ enum: ["recorded", "inferred", "unknown"] }).notNull().default("recorded"),
    addedBy: uuid("added_by").notNull().references(() => people.id),
    createdAt: when("created_at").notNull().defaultNow(),
    changedAt: when("changed_at").notNull().defaultNow(),
    deletedAt: when("deleted_at"),
  },
  (table) => [index("tracker_entries_tracker").on(table.trackerId, table.date)],
).enableRLS();
