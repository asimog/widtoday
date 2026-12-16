import { bigint, index, integer, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { households, people } from "@/server/people/tables";
import { things } from "@/server/permissions/tables";

const when = (name: string) => timestamp(name, { withTimezone: true });

export const files = pgTable(
  "files",
  {
    id: uuid().primaryKey().references(() => things.id),
    householdId: uuid("household_id").notNull().references(() => households.id),
    ownerId: uuid("owner_id").notNull().references(() => people.id),
    kind: text({ enum: ["photo", "voice", "video", "drawing", "document"] }).notNull(),
    type: text().notNull(),
    /** Waiting until the file has arrived and been checked. Nobody can open one that is waiting. */
    state: text({ enum: ["waiting", "ready"] }).notNull().default("waiting"),
    bytes: bigint({ mode: "number" }).notNull(),
    previewType: text("preview_type"),
    previewBytes: integer("preview_bytes").notNull().default(0),
    width: integer(),
    height: integer(),
    seconds: integer(),
    /** What it shows or says, written by a person. This is what makes it findable and describable. */
    caption: text(),
    /** When the photo was taken or the recording made. */
    takenAt: when("taken_at"),
    place: text(),
    version: integer().notNull().default(1),
    createdAt: when("created_at").notNull().defaultNow(),
  },
  (table) => [index("files_owner").on(table.householdId, table.ownerId)],
).enableRLS();
