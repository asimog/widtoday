import { index, integer, jsonb, pgTable, primaryKey, text, timestamp, unique, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { people } from "@/server/people/tables";
import { things } from "@/server/permissions/tables";
import { LIBRARIES } from "@/shared/experiences";

const when = (name: string) => timestamp(name, { withTimezone: true });

/** A saved page, module or app. Its program is in `program_versions`; who it's shared with is in `shares`. */
export const programs = pgTable("programs", {
  id: uuid().primaryKey().references(() => things.id),
  kind: text({ enum: ["page", "module", "app"] }).notNull(),
  title: text().notNull(),
  /** The version people see. */
  version: integer().notNull().default(1),
  /** Set on a person's home page, so each person has one. */
  homeOf: uuid("home_of").unique().references(() => people.id),
  /** What an app is about. Requests made inside it stay on this subject. */
  subject: text(),
  icon: text(),
  /** The component library it was written for. The kind of experience decides it. */
  uses: text({ enum: LIBRARIES }).notNull().default("module"),
  changedAt: when("changed_at").notNull().defaultNow(),
}).enableRLS();

export const programVersions = pgTable(
  "program_versions",
  {
    programId: uuid("program_id").notNull().references(() => programs.id),
    version: integer().notNull(),
    source: text().notNull(),
    /** The component library that made it. */
    library: text().notNull(),
    madeBy: uuid("made_by").notNull().references(() => people.id),
    createdAt: when("created_at").notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.programId, table.version] })],
).enableRLS();

/** Who put a module on someone else's page, so the page can say "New from Mum". */
export const placements = pgTable(
  "placements",
  {
    pageOf: uuid("page_of").notNull().references(() => people.id),
    moduleId: uuid("module_id").notNull().references(() => programs.id),
    addedBy: uuid("added_by").notNull().references(() => people.id),
    createdAt: when("created_at").notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.pageOf, table.moduleId] }), index("placements_module").on(table.moduleId)],
).enableRLS();

/** Someone asking to put a module on another person's page, and the answer. */
export const pageOffers = pgTable(
  "page_offers",
  {
    id: uuid().primaryKey().defaultRandom(),
    moduleId: uuid("module_id").notNull().references(() => programs.id),
    pageOf: uuid("page_of").notNull().references(() => people.id),
    by: uuid("by").notNull().references(() => people.id),
    /** What the person whose page it is could do with it. */
    can: text({ enum: ["see", "add", "change"] }).notNull(),
    answer: text({ enum: ["yes", "no"] }),
    answeredBy: uuid("answered_by").references(() => people.id),
    note: text(),
    /** Whoever asked has seen the answer. */
    seenAt: when("seen_at"),
    createdAt: when("created_at").notNull().defaultNow(),
  },
  (table) => [uniqueIndex("page_offers_waiting").on(table.moduleId, table.pageOf).where(sql`answer is null`), index("page_offers_page").on(table.pageOf), index("page_offers_by").on(table.by)],
).enableRLS();

/**
 * The pages someone's WidToday set up for them, and the modules each began with: their home, the page
 * they share with another person ("with:" and that person's id), the family's history and its
 * storybook. "Reset my page" goes back to this.
 */
export const starts = pgTable(
  "starts",
  {
    id: uuid().primaryKey().defaultRandom(),
    personId: uuid("person_id").notNull().references(() => people.id),
    page: text().notNull(),
    modules: jsonb().$type<string[]>().notNull().default([]),
    at: when("at").notNull().defaultNow(),
  },
  (table) => [unique("starts_one").on(table.personId, table.page)],
).enableRLS();

/**
 * Where someone is in a module, an app or a story. Kept apart from how it looks and who it is
 * shared with. No person means one place shared by everyone using it together.
 */
export const progress = pgTable(
  "progress",
  {
    id: uuid().primaryKey().defaultRandom(),
    thingId: uuid("thing_id").notNull().references(() => things.id),
    personId: uuid("person_id").references(() => people.id),
    state: jsonb().$type<Record<string, unknown>>().notNull(),
    version: integer().notNull().default(1),
    changedAt: when("changed_at").notNull().defaultNow(),
  },
  (table) => [unique("progress_one").on(table.thingId, table.personId).nullsNotDistinct()],
).enableRLS();

/** Points someone kept to come back to. */
export const savedPoints = pgTable(
  "saved_points",
  {
    id: uuid().primaryKey().defaultRandom(),
    progressId: uuid("progress_id").notNull().references(() => progress.id, { onDelete: "cascade" }),
    name: text().notNull(),
    state: jsonb().$type<Record<string, unknown>>().notNull(),
    at: when("at").notNull().defaultNow(),
  },
  (table) => [index("saved_points_progress").on(table.progressId, table.at)],
).enableRLS();

/**
 * How often the renderer reported each kind of problem while showing a saved version, as OpenUI
 * describes measuring reliability. It belongs to a home through its program.
 */
export const screenProblems = pgTable(
  "screen_problems",
  {
    programId: uuid("program_id").notNull().references(() => programs.id),
    version: integer().notNull(),
    /** The renderer's own error code, such as tool-not-found. */
    code: text().notNull(),
    count: integer().notNull().default(1),
    lastAt: when("last_at").notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.programId, table.version, table.code] })],
).enableRLS();
