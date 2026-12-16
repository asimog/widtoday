import { jsonb, pgTable, primaryKey, text, timestamp } from "drizzle-orm/pg-core";

/**
 * Facts from trusted sources, kept so the same one isn't fetched twice and still opens when the
 * source is down. They are about the world, never about a family, so they belong to no household.
 */
export const facts = pgTable(
  "facts",
  {
    kind: text().notNull(),
    key: text().notNull(),
    value: jsonb().notNull(),
    source: text().notNull(),
    page: text().notNull(),
    fetchedAt: timestamp("fetched_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.kind, table.key] })],
).enableRLS();
