import { date, index, integer, jsonb, pgTable, primaryKey, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { people } from "@/server/people/tables";
import { things } from "@/server/permissions/tables";
import type { RepeatRule } from "@/shared/repeat";

const when = (name: string) => timestamp(name, { withTimezone: true });

/** A shared set of tasks, such as chores. Each person sees the part that concerns them. */
export const taskLists = pgTable("task_lists", {
  id: uuid().primaryKey().references(() => things.id),
  name: text().notNull(),
  changedAt: when("changed_at").notNull().defaultNow(),
}).enableRLS();

export const tasks = pgTable(
  "tasks",
  {
    id: uuid().primaryKey().defaultRandom(),
    listId: uuid("list_id").notNull().references(() => taskLists.id),
    name: text().notNull(),
    note: text(),
    /** Whoever does it. Empty means anyone may. */
    doneBy: uuid("done_by").references(() => people.id),
    /** People who take turns, in order. Used instead of `doneBy` when it repeats. */
    turns: jsonb().$type<string[]>(),
    setBy: uuid("set_by").notNull().references(() => people.id),
    /** The day it is due, or the first day if it repeats. */
    due: date({ mode: "string" }),
    repeats: jsonb().$type<RepeatRule>(),
    source: text({ enum: ["recorded", "inferred", "unknown"] }).notNull().default("recorded"),
    version: integer().notNull().default(1),
    createdAt: when("created_at").notNull().defaultNow(),
    changedAt: when("changed_at").notNull().defaultNow(),
    deletedAt: when("deleted_at"),
  },
  (table) => [index("tasks_list").on(table.listId), index("tasks_done_by").on(table.doneBy)],
).enableRLS();

/** A task finished once. A repeating task has one for each day it was done. */
export const taskDone = pgTable(
  "task_done",
  {
    taskId: uuid("task_id").notNull().references(() => tasks.id),
    /** The day it was for. Tasks with no day use 0001-01-01. */
    day: date({ mode: "string" }).notNull(),
    by: uuid("by").notNull().references(() => people.id),
    at: when("at").notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.taskId, table.day] })],
).enableRLS();
