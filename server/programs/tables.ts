import { index, integer, pgTable, primaryKey, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { people } from "@/server/people/tables";
import { things } from "@/server/permissions/tables";

const when = (name: string) => timestamp(name, { withTimezone: true });

/** A saved page or module. Its program is in `program_versions`; who it's shared with is in `shares`. */
export const programs = pgTable("programs", {
  id: uuid().primaryKey().references(() => things.id),
  kind: text({ enum: ["page", "module"] }).notNull(),
  title: text().notNull(),
  /** The version people see. */
  version: integer().notNull().default(1),
  /** Set on a person's home page, so each person has one. */
  homeOf: uuid("home_of").unique().references(() => people.id),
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
