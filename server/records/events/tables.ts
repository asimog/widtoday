import { date, index, integer, jsonb, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { things } from "@/server/permissions/tables";
import type { RepeatRule } from "@/shared/repeat";

const when = (name: string) => timestamp(name, { withTimezone: true });

/** Each event is shared by itself, so one can be private while the next is for everyone. */
export const events = pgTable(
  "events",
  {
    id: uuid().primaryKey().references(() => things.id),
    name: text().notNull(),
    kind: text({ enum: ["event", "birthday", "anniversary", "appointment"] }).notNull().default("event"),
    date: date({ mode: "string" }).notNull(),
    /** The last day, for something longer than a day. */
    until: date({ mode: "string" }),
    /** Where the household lives, such as 17:30. Empty means all day. */
    time: text(),
    place: text(),
    note: text(),
    repeats: jsonb().$type<RepeatRule>(),
    source: text({ enum: ["recorded", "inferred", "unknown"] }).notNull().default("recorded"),
    version: integer().notNull().default(1),
    changedAt: when("changed_at").notNull().defaultNow(),
  },
  (table) => [index("events_date").on(table.date)],
).enableRLS();
