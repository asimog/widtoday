import { date, index, integer, jsonb, pgTable, primaryKey, text, timestamp, unique, uuid } from "drizzle-orm/pg-core";
import { people } from "@/server/people/tables";
import { things } from "@/server/permissions/tables";

const when = (name: string) => timestamp(name, { withTimezone: true });

/** Characters, worlds, memories, albums and the rest. What each kind holds is in shared/creations.ts. */
export const creations = pgTable(
  "creations",
  {
    id: uuid().primaryKey().references(() => things.id),
    kind: text().notNull(),
    name: text().notNull(),
    details: jsonb().$type<Record<string, unknown>>().notNull(),
    source: text({ enum: ["recorded", "inferred", "unknown"] }).notNull().default("recorded"),
    version: integer().notNull().default(1),
    changedAt: when("changed_at").notNull().defaultNow(),
  },
  (table) => [index("creations_kind").on(table.kind)],
).enableRLS();

/** Things someone has found or earned, such as a molecule or a sticker. Finding it twice keeps one. */
export const collected = pgTable(
  "collected",
  {
    id: uuid().primaryKey().defaultRandom(),
    personId: uuid("person_id").notNull().references(() => people.id),
    kind: text().notNull(),
    /** The same thing always has the same key, such as "water". */
    key: text().notNull(),
    name: text().notNull(),
    /** Where it came from, if it is something in WidToday. */
    thingId: uuid("thing_id").references(() => things.id),
    details: jsonb().$type<Record<string, unknown>>().notNull().default({}),
    at: when("at").notNull().defaultNow(),
  },
  (table) => [unique("collected_once").on(table.personId, table.kind, table.key)],
).enableRLS();

/** What someone ticked in a routine on one day. The next day starts fresh. */
export const routineDone = pgTable(
  "routine_done",
  {
    routineId: uuid("routine_id").notNull().references(() => creations.id),
    personId: uuid("person_id").notNull().references(() => people.id),
    day: date({ mode: "string" }).notNull(),
    step: integer().notNull(),
  },
  (table) => [primaryKey({ columns: [table.routineId, table.personId, table.day, table.step] })],
).enableRLS();
