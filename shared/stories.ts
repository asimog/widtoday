import { z } from "zod/v4";

/**
 * The shape of a playable story: its places, what can be carried, how characters feel, and where each
 * choice leads. It is ordinary data, planned before any part is written. The words come later.
 */
const key = z.string().regex(/^[a-z][a-z0-9_]{0,39}$/);

/** What a choice needs before it can be taken. */
export const need = z.union([
  z.object({ has: key.describe("an item key from items") }),
  z.object({ lacks: key.describe("an item key they must not have") }),
  z.object({ feeling: key.describe("a character key"), least: z.number().int().min(-3).max(3) }),
]);

/** What taking a choice does. */
export const effect = z.union([
  z.object({ gets: key.describe("an item key from items") }),
  z.object({ loses: key.describe("an item key from items") }),
  z.object({ feeling: key.describe("a character key"), by: z.number().int().min(-3).max(3) }),
]);

export const storyChoice = z.object({
  id: key,
  label: z.string().min(1).max(120),
  to: key.describe("the part it leads to"),
  needs: z.array(need).max(4).optional().describe("objects like {has: key}, {lacks: key}, or {feeling: key, least: n}, never strings"),
  does: z.array(effect).max(4).optional().describe("objects like {gets: key}, {loses: key}, or {feeling: key, by: n}, never strings"),
  why_not: z.string().max(160).optional().describe("what the reader is told while they can't take it"),
});

export const storyPart = z.object({
  key,
  outline: z.string().min(1).max(600).describe("what happens here, for whoever writes it"),
  ending: z.boolean().optional(),
  /** Exactly two, or none when it is an ending. The engine checks that. */
  choices: z.array(storyChoice).max(2).default([]),
});

export const storyShape = z.object({
  about: z.string().max(2000).optional().describe("the world, the feeling and who is in it"),
  start: key,
  items: z.record(key, z.string().max(80)).default({}).describe("things, clues and promises the reader can have, with their names"),
  characters: z.record(key, z.string().max(80)).default({}),
  parts: z.array(storyPart).min(1).max(80),
});

export type Need = z.infer<typeof need>;
export type StoryChoice = z.infer<typeof storyChoice>;
export type StoryShape = z.infer<typeof storyShape>;

/** Where a reader is. Kept as their place, apart from the story itself. */
export const storyState = z.object({
  at: key,
  has: z.array(key),
  feelings: z.record(key, z.number()),
  /** Choice ids in the order they were taken, as "part.choice". */
  path: z.array(z.string()),
  /** The words of each choice as they were when it was taken, so changing the story later never changes what someone did. */
  said: z.record(z.string(), z.string()).optional(),
});
export type StoryState = z.infer<typeof storyState>;

export const THEMES = ["storybook", "cinematic", "dream", "retro", "console"] as const;
export type Theme = (typeof THEMES)[number];

/** Where a story begins, so its cover shows that and not just any place. Null until its first picture is there. */
export type Cover = { place: string; time: string } | null;
export function coverIn(scene: string | null | undefined): Cover {
  const found = /\bScene\("([^"]+)", "([^"]+)"/.exec(scene ?? "");
  return found ? { place: found[1]!, time: found[2]! } : null;
}
