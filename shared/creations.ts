import { z } from "zod/v4";

/**
 * Things people make and reuse: a character can be in any story, a world can hold several. Each kind
 * is a row of data here, so adding one needs no new tables, tools or permission checks.
 */
const words = (most: number) => z.string().trim().max(most);
const file = z.uuid().describe("the id of a photo, drawing or recording");
/** Drawn by our own code. The same kind and seed always draw the same picture. */
const art = z.object({ kind: z.string().max(40), seed: z.string().max(80) });

export const creationKinds = {
  character: {
    feature: "characters",
    plural: "characters",
    about: "someone who can appear in any story, picture or lesson",
    details: z.object({
      look: words(600).optional(),
      personality: words(600).optional(),
      history: words(1500).optional(),
      picture: file.optional(),
      art: art.optional(),
    }),
  },
  world: {
    feature: "characters",
    plural: "worlds",
    about: "a place stories can share, with its own places, rules and moods",
    details: z.object({
      description: words(1500).optional(),
      places: z.array(z.object({ name: words(80), description: words(400).optional() })).max(30).optional(),
      rules: z.array(words(200)).max(20).optional(),
      mood: words(200).optional(),
      picture: file.optional(),
      art: art.optional(),
    }),
  },
  memory: {
    feature: "memories",
    plural: "memories",
    about: "something someone remembers, in their own words or voice",
    details: z.object({
      text: words(4000).optional().describe("a few lines written by the person, or by someone helping them"),
      when: words(80).optional().describe("as they say it, such as summer 1974"),
      place: words(120).optional(),
      recording: file.optional().describe("kept exactly as it was recorded"),
      photos: z.array(file).max(30).optional(),
    }),
  },
  object: {
    feature: "memories",
    plural: "treasured_objects",
    about: "a treasured thing, such as a watch, with the story behind it",
    details: z.object({
      description: words(1500).optional(),
      came_from: words(200).optional(),
      photos: z.array(file).max(30).optional(),
    }),
  },
  album: {
    feature: "memories",
    plural: "albums",
    about: "photos gathered together, with captions",
    details: z.object({ photos: z.array(z.object({ file, caption: words(300).optional() })).max(300) }),
  },
  book: {
    feature: "memories",
    plural: "books",
    about: "pages that turn, made from stories, memories, photos or drawings",
    details: z.object({
      cover: art.optional(),
      pages: z
        .array(z.object({ text: words(3000).optional(), picture: file.optional(), from: z.uuid().optional().describe("the thing this page came from") }))
        .max(200),
    }),
  },
  quest: {
    feature: "collections",
    plural: "quests",
    about: "a few activities with one aim and something to keep at the end",
    details: z.object({
      aim: words(300),
      steps: z.array(z.object({ key: z.string().regex(/^[a-z][a-z0-9_]{0,39}$/), name: words(160) })).min(1).max(12),
      reward: words(160).describe("something to keep, such as a sticker or a page in a book"),
    }),
  },
} as const satisfies Record<string, { feature: string; plural: string; about: string; details: z.ZodObject }>;

export type CreationKind = keyof typeof creationKinds;
export type Details<Kind extends CreationKind = CreationKind> = z.infer<(typeof creationKinds)[Kind]["details"]>;
export const KINDS = Object.keys(creationKinds) as CreationKind[];
