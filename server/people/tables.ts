import { boolean, index, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

const when = (name: string) => timestamp(name, { withTimezone: true });

export const households = pgTable("households", {
  id: uuid().primaryKey().defaultRandom(),
  name: text().notNull(),
  /** ISO code, such as INR. */
  currency: text().notNull(),
  /** Such as Asia/Kolkata. */
  timeZone: text("time_zone").notNull(),
  createdAt: when("created_at").notNull().defaultNow(),
}).enableRLS();

export const people = pgTable(
  "people",
  {
    id: uuid().primaryKey().defaultRandom(),
    householdId: uuid("household_id").notNull().references(() => households.id),
    name: text().notNull(),
    role: text({ enum: ["owner", "owner_delegate", "adult", "child", "grandparent"] }).notNull(),
    /** What they type to sign in, in small letters. Empty until they choose one. */
    username: text().unique(),
    /** scrypt, with its own salt. Never the password itself. */
    passwordHash: text("password_hash"),
    /** A picture they uploaded of themselves: a file id. Empty means their drawn face. */
    photo: uuid(),
    pausedAt: when("paused_at"),
    /** No longer part of the household. What they made is kept. */
    removedAt: when("removed_at"),
    createdAt: when("created_at").notNull().defaultNow(),
  },
  (table) => [index("people_household").on(table.householdId)],
).enableRLS();

/** One device a person is signed in on. Only a hash of its secret is kept. */
export const signIns = pgTable(
  "sign_ins",
  {
    id: uuid().primaryKey().defaultRandom(),
    personId: uuid("person_id").notNull().references(() => people.id),
    secretHash: text("secret_hash").notNull().unique(),
    device: text().notNull(),
    expiresAt: when("expires_at").notNull(),
    endedAt: when("ended_at"),
    lastUsedAt: when("last_used_at").notNull().defaultNow(),
    /** The device shows only a child's home until the Owner or OwnerDelegate turns this off. */
    childMode: boolean("child_mode").notNull().default(false),
    /** Who was using the device before children's mode, so it can go back to them. */
    heldFor: uuid("held_for").references(() => people.id),
    /** The person has been told about this new device. */
    toldAt: when("told_at"),
    createdAt: when("created_at").notNull().defaultNow(),
  },
  (table) => [index("sign_ins_person").on(table.personId)],
).enableRLS();

/** A link made for one person. It works once and expires. Only a hash of its code is kept. */
export const invitations = pgTable(
  "invitations",
  {
    id: uuid().primaryKey().defaultRandom(),
    personId: uuid("person_id").notNull().references(() => people.id),
    codeHash: text("code_hash").notNull().unique(),
    /** Empty when it was made by the owner-link command. */
    madeBy: uuid("made_by").references(() => people.id),
    expiresAt: when("expires_at").notNull(),
    usedAt: when("used_at"),
    createdAt: when("created_at").notNull().defaultNow(),
  },
  (table) => [index("invitations_person").on(table.personId)],
).enableRLS();
