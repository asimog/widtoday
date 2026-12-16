import { boolean, index, integer, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { people } from "@/server/people/tables";
import { things } from "@/server/permissions/tables";

const when = (name: string) => timestamp(name, { withTimezone: true });

export const lists = pgTable("lists", {
  id: uuid().primaryKey().references(() => things.id),
  name: text().notNull(),
  version: integer().notNull().default(1),
  changedAt: when("changed_at").notNull().defaultNow(),
}).enableRLS();

export const listItems = pgTable(
  "list_items",
  {
    id: uuid().primaryKey().defaultRandom(),
    listId: uuid("list_id").notNull().references(() => lists.id),
    name: text().notNull(),
    done: boolean().notNull().default(false),
    version: integer().notNull().default(1),
    source: text({ enum: ["recorded", "inferred", "unknown"] }).notNull().default("recorded"),
    addedBy: uuid("added_by").notNull().references(() => people.id),
    createdAt: when("created_at").notNull().defaultNow(),
    changedAt: when("changed_at").notNull().defaultNow(),
    deletedAt: when("deleted_at"),
  },
  (table) => [index("list_items_list").on(table.listId)],
).enableRLS();
