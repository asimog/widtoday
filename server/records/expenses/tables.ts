import { date, index, integer, jsonb, numeric, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { people } from "@/server/people/tables";
import { things } from "@/server/permissions/tables";
import type { RepeatRule } from "@/shared/repeat";

const when = (name: string) => timestamp(name, { withTimezone: true });

/** A set of money records, either one person's own or shared with whoever needs it. */
export const moneyBooks = pgTable("money_books", {
  id: uuid().primaryKey().references(() => things.id),
  name: text().notNull(),
  changedAt: when("changed_at").notNull().defaultNow(),
}).enableRLS();

export const moneyEntries = pgTable(
  "money_entries",
  {
    id: uuid().primaryKey().defaultRandom(),
    bookId: uuid("book_id").notNull().references(() => moneyBooks.id),
    kind: text({ enum: ["income", "bill", "spending", "saving", "loan", "paid_back"] }).notNull(),
    name: text().notNull(),
    category: text(),
    /** Exact, never a rounded number. Always above zero; `kind` says which way it goes. */
    amount: numeric({ precision: 14, scale: 2 }).notNull(),
    /** The day, or the first day if it repeats. */
    date: date({ mode: "string" }).notNull(),
    repeats: jsonb().$type<RepeatRule>(),
    /** Who paid, or who earned it. */
    paidBy: uuid("paid_by").references(() => people.id),
    /** Who it was for, shared equally. Empty means it isn't split. For `paid_back`, who was paid. */
    sharedBy: jsonb("shared_by").$type<string[]>().notNull().default([]),
    /** Parts that came from a photo and still need checking. */
    unsure: jsonb().$type<string[]>().notNull().default([]),
    addedBy: uuid("added_by").notNull().references(() => people.id),
    source: text({ enum: ["recorded", "inferred", "unknown"] }).notNull().default("recorded"),
    version: integer().notNull().default(1),
    createdAt: when("created_at").notNull().defaultNow(),
    changedAt: when("changed_at").notNull().defaultNow(),
    deletedAt: when("deleted_at"),
  },
  (table) => [index("money_entries_book").on(table.bookId, table.date)],
).enableRLS();
