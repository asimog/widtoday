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
  input: Input;
  output: Output;
};

export const defineTool = <Input extends z.ZodObject, Output extends z.ZodObject>(
  tool: Tool<Input, Output>,
) => tool;

export const shareWith = z
  .array(z.object({ person: z.uuid().describe("the person's id"), can: z.enum(["see", "add"]) }))
  .optional()
  .describe('people the request names. "add" lets them add and change things, "see" only look');

/** What a save gives back to a screen. */
export const saved = z.object({ id: z.uuid() });
