import { boolean, index, jsonb, pgTable, primaryKey, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { households, people } from "@/server/people/tables";
import { things } from "@/server/permissions/tables";
import { THREAD_KINDS, type Reply } from "@/shared/chat";

const when = (name: string) => timestamp(name, { withTimezone: true });

/** Every chat. Which kinds there are is in `shared/chat.ts`. */
export const conversations = pgTable(
  "conversations",
  {
    id: uuid().primaryKey().defaultRandom(),
    householdId: uuid("household_id").notNull().references(() => households.id),
    kind: text({ enum: THREAD_KINDS }).notNull(),
    /** For a group, and for a chat of someone's own once it has begun. */
    name: text(),
    /**
     * What there is only one chat for: two people's ids in order, "home" and the household, "mine" and a
     * person, or "thing" and what the chat is about.
     */
    pair: text().unique(),
    /** The screen, app or story a thing's chat is about. */
    aboutId: uuid("about_id").references(() => things.id),
    madeBy: uuid("made_by").notNull().references(() => people.id),
    createdAt: when("created_at").notNull().defaultNow(),
  },
  (table) => [index("conversations_household").on(table.householdId)],
).enableRLS();

export const members = pgTable(
  "conversation_members",
  {
    conversationId: uuid("conversation_id").notNull().references(() => conversations.id),
    personId: uuid("person_id").notNull().references(() => people.id),
    /** They see only what comes after this. */
    joinedAt: when("joined_at").notNull().defaultNow(),
    leftAt: when("left_at"),
    readAt: when("read_at"),
  },
  (table) => [primaryKey({ columns: [table.conversationId, table.personId] }), index("members_person").on(table.personId)],
).enableRLS();

export const messages = pgTable(
  "messages",
  {
    id: uuid().primaryKey().defaultRandom(),
    conversationId: uuid("conversation_id").notNull().references(() => conversations.id),
    by: uuid("by").notNull().references(() => people.id),
    /** Made by WidToday because `by` asked. It holds a thing or a card, with one short line at most. */
    fromWidToday: boolean("from_widtoday").notNull().default(false),
    text: text(),
    /** A photo, a voice note, or anything made in WidToday. */
    thingId: uuid("thing_id").references(() => things.id),
    /** A card to answer, or what went wrong, when there is no thing to show. */
    reply: jsonb().$type<Reply>(),
    removedAt: when("removed_at"),
    at: when("at").notNull().defaultNow(),
  },
  (table) => [index("messages_conversation").on(table.conversationId, table.at)],
).enableRLS();

/** Something shared on the feed. It points to the real thing, never a copy. */
export const posts = pgTable("posts", {
  id: uuid().primaryKey().references(() => things.id),
  text: text(),
  aboutId: uuid("about_id").references(() => things.id),
  at: when("at").notNull().defaultNow(),
}).enableRLS();

export const reactions = pgTable(
  "reactions",
  {
    postId: uuid("post_id").notNull().references(() => posts.id),
    personId: uuid("person_id").notNull().references(() => people.id),
    emoji: text().notNull(),
  },
  (table) => [primaryKey({ columns: [table.postId, table.personId] })],
).enableRLS();

export const comments = pgTable(
  "comments",
  {
    id: uuid().primaryKey().defaultRandom(),
    postId: uuid("post_id").notNull().references(() => posts.id),
    by: uuid("by").notNull().references(() => people.id),
    text: text(),
    recording: uuid().references(() => things.id),
    removedAt: when("removed_at"),
    at: when("at").notNull().defaultNow(),
  },
  (table) => [index("comments_post").on(table.postId, table.at)],
).enableRLS();

export const votes = pgTable("votes", {
  id: uuid().primaryKey().references(() => things.id),
  question: text().notNull(),
  options: jsonb().$type<string[]>().notNull(),
  closedAt: when("closed_at"),
}).enableRLS();

/** One choice for each person. Choosing again replaces it. */
export const ballots = pgTable(
  "ballots",
  {
    voteId: uuid("vote_id").notNull().references(() => votes.id),
    personId: uuid("person_id").notNull().references(() => people.id),
    option: text().notNull(),
  },
  (table) => [primaryKey({ columns: [table.voteId, table.personId] })],
).enableRLS();

/**
 * The Family Storybook: what stands on the shelf everyone shares. Someone offers a thing, and its
 * maker agrees before it goes there. No answer yet means the maker hasn't said.
 */
export const storybook = pgTable(
  "storybook",
  {
    thingId: uuid("thing_id").primaryKey().references(() => things.id),
    offeredBy: uuid("offered_by").notNull().references(() => people.id),
    answer: text({ enum: ["yes", "no"] }),
    at: when("at").notNull().defaultNow(),
  },
).enableRLS();

/** The family's weeks that became a story. */
export const recaps = pgTable(
  "recaps",
  {
    storyId: uuid("story_id").primaryKey().references(() => things.id),
    householdId: uuid("household_id").notNull().references(() => households.id),
    at: when("at").notNull().defaultNow(),
  },
  (table) => [index("recaps_household").on(table.householdId, table.at)],
).enableRLS();
