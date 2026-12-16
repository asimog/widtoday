import { z } from "zod/v4";

/**
 * One description for each tool. The AI's prompt, the checks on what it wrote, the server route
 * and the screens all read this, so they can't disagree. What a tool does lives in agent/tools.
 */
export type Tool<
  Input extends z.ZodObject = z.ZodObject,
  Output extends z.ZodObject = z.ZodObject,
> = {
  name: string;
  description: string;
  feature: string;
  kind: "read" | "save";
  /** `screen` tools run from a screen, through Query and Mutation. `agent` tools run while the AI works. */
  usedBy: "screen" | "agent";
  /** It makes a new thing and returns its id. Cleared away if the request then fails. */
  makes?: boolean;
  input: Input;
  output: Output;
};

export const defineTool = <Input extends z.ZodObject, Output extends z.ZodObject>(
  tool: Tool<Input, Output>,
) => tool;

export const shareWith = z
  .array(
    z.object({
      person: z.union([z.uuid(), z.literal("everyone")]).describe("the person's id, or everyone for the whole household"),
      can: z.enum(["see", "add", "change"]),
    }),
  )
  .optional()
  .describe('Leave this out unless the request itself says to share. Then only the people it names. "see" only looks, "add" also adds and ticks things, "change" also changes how the module works');

/** What a save gives back to a screen. */
export const saved = z.object({ id: z.uuid() });
