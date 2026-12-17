import { index, jsonb, pgTable, text, timestamp, unique, uuid } from "drizzle-orm/pg-core";
import { households, people } from "@/server/people/tables";

const when = (name: string) => timestamp(name, { withTimezone: true });

/** What the Owner or OwnerDelegate chose, or what someone chose for themselves. No person means for everyone. */
export const choices = pgTable(
  "choices",
  {
    id: uuid().primaryKey().defaultRandom(),
    householdId: uuid("household_id").notNull().references(() => households.id),
    personId: uuid("person_id").references(() => people.id),
    name: text().notNull(),
    value: jsonb().notNull(),
  },
  (table) => [unique("choices_one").on(table.householdId, table.personId, table.name).nullsNotDistinct()],
).enableRLS();

/** Someone pressed "Something feels wrong". Only the people who run the household can see it. */
export const reports = pgTable(
  "reports",
  {
    id: uuid().primaryKey().defaultRandom(),
    householdId: uuid("household_id").notNull().references(() => households.id),
    by: uuid("by").notNull().references(() => people.id),
    /** What was on the screen. An id only, so seeing the report never opens something private. */
    thingId: uuid("thing_id"),
    words: text(),
    at: when("at").notNull().defaultNow(),
    closedAt: when("closed_at"),
  },
  (table) => [index("reports_household").on(table.householdId)],
).enableRLS();
