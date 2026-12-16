import { index, integer, jsonb, pgTable, primaryKey, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { households, people } from "@/server/people/tables";

const when = (name: string) => timestamp(name, { withTimezone: true });

/** Anything that can be owned and shared: a list, a tracker, a module, a page. */
export const things = pgTable(
  "things",
  {
    id: uuid().primaryKey().defaultRandom(),
    householdId: uuid("household_id").notNull().references(() => households.id),
    kind: text().notNull(),
    ownerId: uuid("owner_id").notNull().references(() => people.id),
    /** Goes up each time who it is shared with changes. */
    sharingVersion: integer("sharing_version").notNull().default(1),
    deletedAt: when("deleted_at"),
    createdAt: when("created_at").notNull().defaultNow(),
  },
  (table) => [index("things_owner").on(table.householdId, table.ownerId)],
).enableRLS();

export const shares = pgTable(
  "shares",
  {
    thingId: uuid("thing_id").notNull().references(() => things.id),
    personId: uuid("person_id").notNull().references(() => people.id),
    access: text({ enum: ["see", "add"] }).notNull(),
    sharedBy: uuid("shared_by").notNull().references(() => people.id),
    createdAt: when("created_at").notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.thingId, table.personId] }), index("shares_person").on(table.personId)],
).enableRLS();

/** A feature switched off for the whole household, or for one person. */
export const featuresOff = pgTable(
  "features_off",
  {
    id: uuid().primaryKey().defaultRandom(),
    householdId: uuid("household_id").notNull().references(() => households.id),
    personId: uuid("person_id").references(() => people.id),
    feature: text().notNull(),
  },
  (table) => [index("features_off_household").on(table.householdId, table.feature)],
).enableRLS();

/** A rule the Owner or OwnerDelegate set for one person and one action. */
export const personRules = pgTable(
  "person_rules",
  {
    personId: uuid("person_id").notNull().references(() => people.id),
    action: text().notNull(),
    answer: text({ enum: ["ask", "no"] }).notNull(),
  },
  (table) => [primaryKey({ columns: [table.personId, table.action] })],
).enableRLS();

/** One yes, for one person doing one exact action, used once. */
export const approvals = pgTable(
  "approvals",
  {
    id: uuid().primaryKey().defaultRandom(),
    personId: uuid("person_id").notNull().references(() => people.id),
    action: text().notNull(),
    /** Identifies exactly what was asked for. */
    subject: text().notNull(),
    approvedBy: uuid("approved_by").references(() => people.id),
    expiresAt: when("expires_at").notNull(),
    usedAt: when("used_at"),
    createdAt: when("created_at").notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("approvals_waiting").on(table.personId, table.action, table.subject).where(sql`used_at is null`),
  ],
).enableRLS();

/** Answers already given to a save, so the same request twice does the work once. */
export const savedRequests = pgTable(
  "saved_requests",
  {
    personId: uuid("person_id").notNull().references(() => people.id),
    key: text().notNull(),
    action: text().notNull(),
    answer: jsonb(),
    createdAt: when("created_at").notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.personId, table.key] })],
).enableRLS();
