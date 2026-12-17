import { boolean, date, index, integer, jsonb, pgTable, primaryKey, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { people } from "@/server/people/tables";
import { things } from "@/server/permissions/tables";
import type { RepeatRule } from "@/shared/repeat";

const when = (name: string) => timestamp(name, { withTimezone: true });

/** Days and times stay readable, so reminders work. What it is and how to take it is encrypted. */
export const medicines = pgTable(
  "medicines",
  {
    id: uuid().primaryKey().references(() => things.id),
    /** Who takes it. */
    forPerson: uuid("for_person").notNull().references(() => people.id),
    sealed: text().notNull(),
    /** Where the household lives, such as 08:00. */
    times: jsonb().$type<string[]>().notNull(),
    from: date("from_day", { mode: "string" }).notNull(),
    repeats: jsonb().$type<RepeatRule>().notNull(),
    /** Doses left, if someone is counting, and how many left means it is time to get more. */
    left: integer("doses_left"),
    refillAt: integer("refill_at"),
    stopped: boolean().notNull().default(false),
    checkedBy: uuid("checked_by").references(() => people.id),
    checkedAt: when("checked_at"),
    version: integer().notNull().default(1),
    changedAt: when("changed_at").notNull().defaultNow(),
  },
  (table) => [index("medicines_person").on(table.forPerson)],
).enableRLS();

/** What someone said about one dose. No row means nobody has confirmed it. */
export const doses = pgTable(
  "doses",
  {
    medicineId: uuid("medicine_id").notNull().references(() => medicines.id),
    day: date({ mode: "string" }).notNull(),
    time: text().notNull(),
    answer: text({ enum: ["taken", "skipped"] }).notNull(),
    /** Confirmed more than an hour after it was due. */
    late: boolean().notNull(),
    by: uuid("by").notNull().references(() => people.id),
    at: when("at").notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.medicineId, table.day, table.time] })],
).enableRLS();
