import { sql, type SQL } from "drizzle-orm";
import { customType, index, pgTable, primaryKey, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { households, people } from "@/server/people/tables";
import { things } from "@/server/permissions/tables";

const tsvector = customType<{ data: string }>({ dataType: () => "tsvector" });

/** The words each thing can be found by. Who may find it is asked of permissions, every time. */
export const searchEntries = pgTable(
  "search_entries",
  {
    thingId: uuid("thing_id").primaryKey().references(() => things.id),
    kind: text().notNull(),
    title: text().notNull(),
    words: text().notNull(),
    changedAt: timestamp("changed_at", { withTimezone: true }).notNull().defaultNow(),
    found: tsvector().generatedAlwaysAs(
      (): SQL => sql`setweight(to_tsvector('english', ${searchEntries.title}), 'A') || setweight(to_tsvector('english', ${searchEntries.words}), 'B')`,
    ),
  },
  (table) => [index("search_entries_found").using("gin", table.found)],
).enableRLS();

/** What each person used last, so "this" and "the one from yesterday" can be worked out. */
export const recentUse = pgTable(
  "recent_use",
  {
    personId: uuid("person_id").notNull().references(() => people.id),
    thingId: uuid("thing_id").notNull().references(() => things.id),
    at: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.personId, table.thingId] })],
).enableRLS();

/** How many times the web was searched, for the monthly limit. Never what was searched for. */
export const lookups = pgTable(
  "lookups",
  {
    id: uuid().primaryKey().defaultRandom(),
    householdId: uuid("household_id").notNull().references(() => households.id),
    kind: text({ enum: ["web", "pictures"] }).notNull(),
    at: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("lookups_month").on(table.householdId, table.kind, table.at)],
).enableRLS();
