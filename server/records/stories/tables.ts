import { index, integer, jsonb, pgTable, primaryKey, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { things } from "@/server/permissions/tables";
import { THEMES, type StoryShape } from "@/shared/stories";

const when = (name: string) => timestamp(name, { withTimezone: true });

export const stories = pgTable("stories", {
  id: uuid().primaryKey().references(() => things.id),
  title: text().notNull(),
  /** `told` needs no choices. `playable` needs them. */
  kind: text({ enum: ["told", "playable"] }).notNull(),
  theme: text({ enum: THEMES }).notNull(),
  /** The whole plan of a playable story. Empty for one that is simply told. */
  shape: jsonb().$type<StoryShape>(),
  version: integer().notNull().default(1),
  changedAt: when("changed_at").notNull().defaultNow(),
  /** How many pages a told story will have, or how many steps deep an adventure goes, as asked. */
  length: integer(),
  /** A told story's plan: one line for each page, so pages written later carry on the same story. */
  beats: jsonb().$type<string[]>(),
}).enableRLS();

/** A part, written when the first reader reaches it. The scene is optional. */
export const storyParts = pgTable(
  "story_parts",
  {
    storyId: uuid("story_id").notNull().references(() => stories.id),
    /** Its key in the shape, or its number, such as "1", when the story is told. */
    key: text().notNull(),
    place: integer().notNull(),
    narrative: text().notNull(),
    /** A checked OpenUI program, or nothing. */
    scene: text(),
    library: text(),
    /** The version of the story it was written for. An older one may need writing again. */
    writtenFor: integer("written_for").notNull(),
    createdAt: when("created_at").notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.storyId, table.key] }), index("story_parts_order").on(table.storyId, table.place)],
).enableRLS();
