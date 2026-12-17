import { doublePrecision, index, pgTable, text, timestamp, unique, uuid } from "drizzle-orm/pg-core";
import { households, people } from "@/server/people/tables";
import { things } from "@/server/permissions/tables";

/**
 * A picture or a reading made by an optional service for part of a story, and what it cost. The same
 * words are never paid for twice.
 */
export const madeFiles = pgTable(
  "made_files",
  {
    id: uuid().primaryKey().defaultRandom(),
    householdId: uuid("household_id").notNull().references(() => households.id),
    /** Who was reading when it was made. */
    personId: uuid("person_id").notNull().references(() => people.id),
    thingId: uuid("thing_id").notNull().references(() => things.id),
    kind: text({ enum: ["picture", "narration"] }).notNull(),
    /** Of the words it was made from. */
    hash: text().notNull(),
    state: text({ enum: ["making", "ready", "failed"] }).notNull().default("making"),
    type: text(),
    /** Held back before the call, and given back if it fails. */
    dollars: doublePrecision().notNull(),
    at: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [unique("made_files_one").on(table.thingId, table.kind, table.hash), index("made_files_month").on(table.householdId, table.kind, table.at)],
).enableRLS();
