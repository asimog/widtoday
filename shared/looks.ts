import { z } from "zod/v4";

/** How someone can be drawn. The same look always gives the same person, in every drawing style. */
export const AGES = ["child", "teen", "adult", "elder"] as const;
export const HAIR = ["short", "bob", "long", "bun", "curly", "bald"] as const;
export const CLOTHES = ["trousers", "shorts", "dress"] as const;
export const POSES = ["stand", "wave", "walk", "reach", "crouch", "think", "cheer", "sit", "kneel"] as const;
export const FEELINGS = ["happy", "sad", "surprised", "worried", "cross", "calm", "thinking", "sleepy"] as const;

const colour = z.string().regex(/^#[0-9a-f]{6}$/i).describe("like #e8604c");

export const lookShape = z.object({
  age: z.enum(AGES),
  hair: z.enum(HAIR),
  clothes: z.enum(CLOTHES),
  skin: colour,
  hairColour: colour,
  top: colour,
  bottom: colour,
  shoes: colour,
  glasses: z.boolean(),
});
export type Look = z.infer<typeof lookShape>;
export type PoseName = (typeof POSES)[number];
export type Feeling = (typeof FEELINGS)[number];
