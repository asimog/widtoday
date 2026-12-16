import { index, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { households, people } from "@/server/people/tables";

/**
 * What WidToday has been told to remember: one set for each person, and one for the household. Each
 * is used only with the people it belongs to.
 */
export const agentMemory = pgTable(
  "agent_memory",
  {
    id: uuid().primaryKey().defaultRandom(),
    householdId: uuid("household_id").notNull().references(() => households.id),
    /** Empty for the whole household. */
    personId: uuid("person_id").references(() => people.id),
    text: text().notNull(),
    madeBy: uuid("made_by").notNull().references(() => people.id),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("agent_memory_of").on(table.householdId, table.personId)],
).enableRLS();
