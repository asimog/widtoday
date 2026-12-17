import { index, integer, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { households, people } from "@/server/people/tables";
import { things } from "@/server/permissions/tables";

const when = (name: string) => timestamp(name, { withTimezone: true });

/**
 * What the Owner and OwnerDelegate decide in private. It isn't a "thing", so it can never be shared,
 * searched, posted or counted as one. What it says is encrypted.
 */
export const planRecords = pgTable(
  "plan_records",
  {
    id: uuid().primaryKey().defaultRandom(),
    householdId: uuid("household_id").notNull().references(() => households.id),
    part: text({ enum: ["keepsake", "role", "paper", "decision", "wish"] }).notNull(),
    aboutThing: uuid("about_thing").references(() => things.id),
    aboutPerson: uuid("about_person").references(() => people.id),
    sealed: text().notNull(),
    level: integer().notNull().default(1),
    madeBy: uuid("made_by").notNull().references(() => people.id),
    version: integer().notNull().default(1),
    removedAt: when("removed_at"),
    changedAt: when("changed_at").notNull().defaultNow(),
  },
  (table) => [index("plan_records_household").on(table.householdId)],
).enableRLS();

/** Every time how settled something is changed, up or down, so moving it down is remembered. */
export const planLevels = pgTable(
  "plan_levels",
  {
    id: uuid().primaryKey().defaultRandom(),
    recordId: uuid("record_id").notNull().references(() => planRecords.id),
    level: integer().notNull(),
    /** For level 4, the document's date and place. For level 5, who reviewed it and when. */
    sealed: text(),
    by: uuid("by").notNull().references(() => people.id),
    at: when("at").notNull().defaultNow(),
  },
  (table) => [index("plan_levels_record").on(table.recordId)],
).enableRLS();
