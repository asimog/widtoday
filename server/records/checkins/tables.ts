import { boolean, date, pgTable, primaryKey, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { people } from "@/server/people/tables";
import { things } from "@/server/permissions/tables";

/** One person's own check-in. Who may see the answers is who it is shared with. */
export const checkinPlans = pgTable("checkin_plans", {
  id: uuid().primaryKey().references(() => things.id),
  personId: uuid("person_id").notNull().unique().references(() => people.id),
  time: text().notNull(),
  /** Their own choice: whether those who may see it are told when they haven't answered. */
  tellIfMissed: boolean("tell_if_missed").notNull().default(false),
  startedOn: date("started_on", { mode: "string" }).notNull(),
}).enableRLS();

export const checkins = pgTable(
  "checkins",
  {
    planId: uuid("plan_id").notNull().references(() => checkinPlans.id),
    day: date({ mode: "string" }).notNull(),
    feeling: text({ enum: ["great", "good", "okay", "not_good"] }).notNull(),
    note: text(),
    /** A voice note, if they left one. */
    recording: uuid().references(() => things.id),
    at: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.planId, table.day] })],
).enableRLS();
