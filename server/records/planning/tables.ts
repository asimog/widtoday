import { boolean, index, integer, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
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
    /** passing, acting or wish. The others are from before, and are read as one of these three. */
    part: text({ enum: ["passing", "acting", "wish", "keepsake", "role", "paper", "decision"] }).notNull(),
    /** Only in records from before. What a decision is about is now inside what is sealed. */
    aboutThing: uuid("about_thing").references(() => things.id),
    aboutPerson: uuid("about_person").references(() => people.id),
    sealed: text().notNull(),
    level: integer().notNull().default(1),
    /** The other of the two is told only that there is something. */
    onlyMe: boolean("only_me").notNull().default(false),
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

/** A look ahead that someone chose to keep, so they can see later what has changed. Nothing else about one is kept. */
export const planLooks = pgTable(
  "plan_looks",
  {
    id: uuid().primaryKey().defaultRandom(),
    householdId: uuid("household_id").notNull().references(() => households.id),
    sealed: text().notNull(),
    madeBy: uuid("made_by").notNull().references(() => people.id),
    at: when("at").notNull().defaultNow(),
  },
  (table) => [index("plan_looks_person").on(table.madeBy)],
).enableRLS();
