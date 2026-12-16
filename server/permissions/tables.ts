import { index, integer, jsonb, pgTable, primaryKey, text, timestamp, unique, uniqueIndex, uuid } from "drizzle-orm/pg-core";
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
    /** What the whole household may do with it, people who join later included. */
    everyone: text({ enum: ["see", "add", "change"] }),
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
    access: text({ enum: ["see", "add", "change"] }).notNull(),
    sharedBy: uuid("shared_by").notNull().references(() => people.id),
    createdAt: when("created_at").notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.thingId, table.personId] }), index("shares_person").on(table.personId)],
).enableRLS();

/** What the Owner or OwnerDelegate chose for a feature, for everyone or for one person. */
export const featureRules = pgTable(
  "feature_rules",
  {
    id: uuid().primaryKey().defaultRandom(),
    householdId: uuid("household_id").notNull().references(() => households.id),
    /** Empty for the whole household. */
    personId: uuid("person_id").references(() => people.id),
    feature: text().notNull(),
    answer: text({ enum: ["on", "ask", "off"] }).notNull(),
  },
  (table) => [unique("feature_rules_one").on(table.householdId, table.personId, table.feature).nullsNotDistinct()],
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

/**
 * Someone asking an adult for a yes, and the answer. A yes covers one action on one thing, works
 * once, and expires.
 */
export const approvals = pgTable(
  "approvals",
  {
    id: uuid().primaryKey().defaultRandom(),
    householdId: uuid("household_id").notNull().references(() => households.id),
    personId: uuid("person_id").notNull().references(() => people.id),
    action: text().notNull(),
    feature: text().notNull(),
    /** Identifies exactly what was asked for. */
    subject: text().notNull(),
    /** What the adult reads. */
    what: text().notNull(),
    /** The request to make again after a yes, if it came from asking WidToday. */
    request: text(),
    /** The other people it would reach. */
    affects: jsonb().$type<string[]>().notNull().default([]),
    answer: text({ enum: ["yes", "no"] }),
    note: text(),
    answeredBy: uuid("answered_by").references(() => people.id),
    expiresAt: when("expires_at"),
    usedAt: when("used_at"),
    /** The request that used it, so it can be given back if that request fails. */
    usedIn: text("used_in"),
    /** The person who asked has seen the answer. */
    seenAt: when("seen_at"),
    createdAt: when("created_at").notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("approvals_waiting").on(table.personId, table.action, table.subject).where(sql`answer is null`),
    index("approvals_household").on(table.householdId),
  ],
).enableRLS();

/** Who did what, and to which id. Never names, titles or contents. */
export const activity = pgTable(
  "activity",
  {
    id: uuid().primaryKey().defaultRandom(),
    householdId: uuid("household_id").notNull().references(() => households.id),
    by: uuid("by").notNull().references(() => people.id),
    action: text().notNull(),
    /** What kind of thing, such as a list. */
    kind: text(),
    thingId: uuid("thing_id"),
    personId: uuid("person_id").references(() => people.id),
    at: when("at").notNull().defaultNow(),
  },
  (table) => [index("activity_household").on(table.householdId, table.at)],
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
