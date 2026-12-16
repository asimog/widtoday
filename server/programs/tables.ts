import { index, integer, jsonb, pgTable, primaryKey, text, timestamp, unique, uuid } from "drizzle-orm/pg-core";
import { people } from "@/server/people/tables";
import { things } from "@/server/permissions/tables";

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
