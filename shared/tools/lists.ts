import { z } from "zod/v4";
import { defineTool, saved, shareWith } from "./define";

const feature = "lists";

export const createListTool = defineTool({
  name: "create_list",
  description: "Make a new empty list, such as groceries or chores. Returns its id.",
  feature,
  kind: "save",
  usedBy: "agent",
  makes: true,
  input: z.object({ name: z.string().min(1).max(80), share_with: shareWith }),
  output: z.object({ id: z.uuid(), name: z.string() }),
});

export const listItemsTool = defineTool({
  name: "list_items",
  description: "Everything on one list, oldest first. `done` is true once it is ticked.",
  feature,
  kind: "read",
  usedBy: "screen",
  input: z.object({ list: z.uuid() }),
  output: z.object({ rows: z.array(z.object({ id: z.uuid(), name: z.string(), done: z.boolean() })) }),
});

export const addItemTool = defineTool({
  name: "add_item",
  description: "Add one thing to a list.",
  feature,
  kind: "save",
  usedBy: "screen",
  input: z.object({ list: z.uuid(), name: z.string().max(200) }),
  output: saved,
});

export const toggleItemTool = defineTool({
  name: "toggle_item",
  description: "Tick one thing on a list, or untick it.",
  feature,
  kind: "save",
  usedBy: "screen",
  input: z.object({ id: z.uuid().describe("the row's id") }),
  output: saved,
});

export const removeItemTool = defineTool({
  name: "remove_item",
  description: "Take one thing off a list.",
  feature,
  kind: "save",
  usedBy: "screen",
  input: z.object({ id: z.uuid().describe("the row's id") }),
  output: saved,
});
