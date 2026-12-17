import { date, index, integer, jsonb, pgTable, primaryKey, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { people } from "@/server/people/tables";
import { things } from "@/server/permissions/tables";
import type { RepeatRule } from "@/shared/repeat";

const when = (name: string) => timestamp(name, { withTimezone: true });

export const reminders = pgTable(
  "reminders",
  {
    id: uuid().primaryKey().references(() => things.id),
    text: text().notNull(),
    forPerson: uuid("for_person").notNull().references(() => people.id),
    date: date({ mode: "string" }).notNull(),
    /** Where the household lives. Empty means any time that day. */
    time: text(),
    repeats: jsonb().$type<RepeatRule>(),
    version: integer().notNull().default(1),
    createdAt: when("created_at").notNull().defaultNow(),
  },
  (table) => [index("reminders_person").on(table.forPerson)],
).enableRLS();

/**
 * Things in the catch-up list that someone has dealt with or put aside. The key says which thing and
 * which day, so working the list out again never brings one back or makes one twice.
 */
export const dealtWith = pgTable(
  "dealt_with",
  {
    personId: uuid("person_id").notNull().references(() => people.id),
    key: text().notNull(),
    at: when("at").notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.personId, table.key] })],
).enableRLS();
