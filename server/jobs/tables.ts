import { boolean, doublePrecision, index, integer, jsonb, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { households, people } from "@/server/people/tables";

const when = (name: string) => timestamp(name, { withTimezone: true });

/** Each request to the AI is a saved job, so a page can close and reopen without losing it. */
export const jobs = pgTable(
  "jobs",
  {
    id: uuid().primaryKey().defaultRandom(),
    householdId: uuid("household_id").notNull().references(() => households.id),
    personId: uuid("person_id").notNull().references(() => people.id),
    kind: text({ enum: ["make", "change"] }).notNull(),
    request: text().notNull(),
    moduleId: uuid("module_id"),
    state: text({ enum: ["waiting", "working", "checking", "saved", "failed", "cancelled"] }).notNull().default("waiting"),
    /** What to tell the person when it fails. */
    message: text(),
    /** Exactly what went wrong, or what was put right on the way. */
    details: jsonb().$type<string[]>().notNull().default([]),
    /** The new screen so far, for a page that was closed and opened again. */
    draft: text(),
    createdAt: when("created_at").notNull().defaultNow(),
    changedAt: when("changed_at").notNull().defaultNow(),
  },
  (table) => [index("jobs_person").on(table.personId, table.createdAt)],
).enableRLS();

/** What each request cost and how it went. Never what the family wrote. */
export const aiUse = pgTable(
  "ai_use",
  {
    id: uuid().primaryKey().defaultRandom(),
    householdId: uuid("household_id").notNull().references(() => households.id),
    jobId: uuid("job_id").notNull().references(() => jobs.id),
    model: text().notNull(),
    promptVersion: text("prompt_version").notNull(),
    /** Held back before the call, then replaced by what it really cost. */
    dollars: doublePrecision().notNull(),
    finished: boolean().notNull().default(false),
    milliseconds: integer(),
    steps: integer(),
    inputTokens: integer("input_tokens"),
    cachedTokens: integer("cached_tokens"),
    outputTokens: integer("output_tokens"),
    /** Codes only, such as "unresolved". */
    firstProblems: jsonb("first_problems").$type<string[]>(),
    repaired: boolean(),
    createdAt: when("created_at").notNull().defaultNow(),
  },
  (table) => [index("ai_use_household").on(table.householdId, table.createdAt)],
).enableRLS();
