import { index, pgTable, text, timestamp, unique, uuid } from "drizzle-orm/pg-core";
import { households, people } from "@/server/people/tables";
import { things } from "@/server/permissions/tables";
import { LINK_KINDS } from "@/shared/links";

/**
 * How two records are connected. Each end is a person or a thing. The kind is always one from a
 * fixed list, because planning works these out and free words can't be worked out.
 */
export const recordLinks = pgTable(
  "record_links",
  {
    id: uuid().primaryKey().defaultRandom(),
    householdId: uuid("household_id").notNull().references(() => households.id),
    fromPerson: uuid("from_person").references(() => people.id),
    fromThing: uuid("from_thing").references(() => things.id),
    kind: text({ enum: LINK_KINDS }).notNull(),
    toPerson: uuid("to_person").references(() => people.id),
    toThing: uuid("to_thing").references(() => things.id),
    source: text({ enum: ["recorded", "inferred"] }).notNull(),
    madeBy: uuid("made_by").notNull().references(() => people.id),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    unique("record_links_one").on(table.fromPerson, table.fromThing, table.kind, table.toPerson, table.toThing).nullsNotDistinct(),
    index("record_links_from").on(table.fromThing),
    index("record_links_to").on(table.toThing),
  ],
).enableRLS();
