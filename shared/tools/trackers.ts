import { z } from "zod/v4";
import { PERIODS } from "@/shared/days";
import { trackerField } from "@/shared/trackers";
import { defineTool, saved, shareWith } from "./define";

const feature = "trackers";

export const createTrackerTool = defineTool({
  name: "create_tracker",
  description:
    "Make a new tracker for something people record again and again, such as watering plants or reading. " +
    "Choose the few things worth recording each time. Every entry already has a date, so don't add one. " +
    "Returns its id and fields.",
  feature,
  kind: "save",
  usedBy: "agent",
  makes: true,
  input: z.object({
    name: z.string().min(1).max(80),
    fields: z.array(trackerField).min(1).max(12),
    share_with: shareWith,
  }),
  output: z.object({ id: z.uuid(), name: z.string(), fields: z.array(trackerField) }),
});

export const trackerEntriesTool = defineTool({
  name: "tracker_entries",
  description:
    "Every entry in one tracker, newest first. Each row has `id`, `date` (like 2026-12-16, for sorting), " +
    "`day` (the same date for showing, such as Today or 3 Dec, so never write 'on' before it) and one value for each of the tracker's fields, under the field's key. A value is null if it wasn't filled in.",
  feature,
  kind: "read",
  usedBy: "screen",
  input: z.object({
    tracker: z.uuid(),
    period: z.enum(PERIODS).optional().describe("only entries in this period; it moves on by itself as time passes"),
  }),
  output: z.object({ rows: z.array(z.looseObject({ id: z.uuid(), date: z.string(), day: z.string() })) }),
});

export const addEntryTool = defineTool({
  name: "add_tracker_entry",
  description:
    "Record one entry. `values` holds the tracker's fields by key. Text from a TextBox is fine for any field. " +
    "Leave out `date` for today.",
  feature,
  kind: "save",
  usedBy: "screen",
  input: z.object({
    tracker: z.uuid(),
    values: z.record(z.string(), z.unknown()),
    date: z.string().nullish().describe("like 2026-12-16"),
  }),
  output: saved,
});

export const removeEntryTool = defineTool({
  name: "remove_tracker_entry",
  description: "Remove one entry from a tracker.",
  feature,
  kind: "save",
  usedBy: "screen",
  input: z.object({ id: z.uuid().describe("the row's id") }),
  output: saved,
});
