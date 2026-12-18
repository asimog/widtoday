import { jsonb, pgTable, text, unique, uuid } from "drizzle-orm/pg-core";
import { households, people } from "@/server/people/tables";

/** What the Owner or OwnerDelegate chose, or what someone chose for themselves. No person means for everyone. */
export const choices = pgTable(
  "choices",
  {
    id: uuid().primaryKey().defaultRandom(),
    householdId: uuid("household_id").notNull().references(() => households.id),
    personId: uuid("person_id").references(() => people.id),
    name: text().notNull(),
    value: jsonb().notNull(),
  },
  (table) => [unique("choices_one").on(table.householdId, table.personId, table.name).nullsNotDistinct()],
).enableRLS();
