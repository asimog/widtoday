import { index, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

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
    pausedAt: when("paused_at"),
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
    createdAt: when("created_at").notNull().defaultNow(),
  },
  (table) => [index("sign_ins_person").on(table.personId)],
).enableRLS();
