import { z } from "zod/v4";
import { repeatRule } from "@/shared/repeat";
import { defineTool, saved, shareWith } from "./define";

const blank = (schema: z.ZodType<string, string>) =>
  z
    .string()
    .nullish()
    .transform((value) => value?.trim() || null)
    .pipe(schema.nullable());
const day = blank(z.iso.date()).describe("like 2026-12-16; blank means today or not known");
const time = blank(z.iso.time({ precision: -1 })).describe("like 17:30");
const person = z
  .union([z.uuid(), z.literal("")])
  .nullish()
  .transform((value) => value || null)
  .describe("the person's id; blank means the person themselves");

/* Reminders */

export const createReminderTool = defineTool({
  name: "create_reminder",
  description: "Set a reminder the person asked for, for them or for someone they name. It shows inside the app at its time. Returns its id.",
  feature: "reminders",
  kind: "save",
  usedBy: "agent",
  makes: true,
  input: z.object({ text: z.string().min(1).max(200), person, date: day, time, repeats: repeatRule.nullish() }),
  output: saved,
});

export const addReminderTool = defineTool({
  name: "add_reminder",
  description: "Set a reminder from a screen, for the person using it or for someone else.",
  feature: "reminders",
  kind: "save",
  usedBy: "screen",
  input: z.object({ text: z.string().max(200), person, date: day, time, repeats: repeatRule.nullish() }),
  output: saved,
});

export const listRemindersTool = defineTool({
  name: "list_reminders",
  description: "Reminders set by or for the person looking, soonest first. `day` is the date in words.",
  feature: "reminders",
  kind: "read",
  usedBy: "screen",
  input: z.object({}),
  output: z.object({
    rows: z.array(
      z.object({
        id: z.uuid(), text: z.string(), who: z.string(), set_by: z.string(), day: z.string(), date: z.string(), time: z.string(),
        repeats: z.string().nullable(), mine: z.boolean(), may_remove: z.boolean(),
      }),
    ),
  }),
});

export const removeReminderTool = defineTool({
  name: "remove_reminder",
  description: "Remove a reminder the person set. Only where `may_remove` is true.",
  feature: "reminders",
  kind: "save",
  usedBy: "screen",
  input: z.object({ id: z.uuid() }),
  output: saved,
});

/* Medicines. There is no tool for the AI to add one: a person writes what was prescribed. */

export const listMedicinesTool = defineTool({
  name: "list_medicines",
  description:
    "Medicines this person may see, exactly as they were recorded, with who checked them. Show the words as they are. Never work out or suggest a dose or a time.",
  feature: "medicines",
  kind: "read",
  usedBy: "screen",
  input: z.object({}),
  output: z.object({
    rows: z.array(
      z.object({
        id: z.uuid(), name: z.string(), dose: z.string(), how: z.string().nullish(), with_food: z.enum(["with", "without", "either"]).nullish(),
        prescribed_by: z.string().nullish(), prescribed_on: z.string().nullish(), who: z.string(), mine: z.boolean(), times: z.array(z.string()),
        left: z.number().nullable(), low: z.boolean(), stopped: z.boolean(), checked: z.string(),
      }),
    ),
  }),
});

export const dosesTodayTool = defineTool({
  name: "doses_today",
  description: "Today's doses in order, each with its state: to_come, due, taken, skipped, late (taken late) or not_confirmed.",
  feature: "medicines",
  kind: "read",
  usedBy: "screen",
  input: z.object({}),
  output: z.object({
    rows: z.array(
      z.object({
        id: z.uuid(), name: z.string(), dose: z.string(), how: z.string(), with_food: z.enum(["with", "without", "either"]), date: z.string(), time: z.string(),
        state: z.enum(["to_come", "due", "taken", "skipped", "late", "not_confirmed"]), who: z.string(), mine: z.boolean(),
      }),
    ),
  }),
});

export const addMedicineTool = defineTool({
  name: "add_medicine",
  description:
    "Keep what was prescribed, in the person's own words from boxes on the screen. Every box starts empty: never fill in a name, dose, time or instruction. `times` is text such as \"08:00, 20:00\".",
  feature: "medicines",
  kind: "save",
  usedBy: "screen",
  input: z.object({
    name: z.string().max(120),
    dose: z.string().max(120),
    times: z.string().max(200).transform((text) => text.split(/[,;]/).map((each) => each.trim()).filter(Boolean)),
    how: z.string().max(400).nullish(),
    prescribed_by: z.string().max(120).nullish(),
    person,
  }),
  output: saved,
});

export const markDoseTool = defineTool({
  name: "mark_dose",
  description: "Record that a dose was taken or skipped. Only from a button the person presses. Pass the row's id, date and time.",
  feature: "medicines",
  kind: "save",
  usedBy: "screen",
  input: z.object({ id: z.uuid(), date: z.iso.date(), time: z.string(), answer: z.enum(["taken", "skipped"]) }),
  output: saved,
});

export const checkMedicineTool = defineTool({
  name: "check_medicine",
  description: "Record that the person looking checked a medicine against what was prescribed.",
  feature: "medicines",
  kind: "save",
  usedBy: "screen",
  input: z.object({ id: z.uuid() }),
  output: saved,
});

/* Check-ins */

export const seeCheckinsTool = defineTool({
  name: "list_checkins",
  description: "How the person, and those who share theirs with them, last answered. `today` is whether they have answered today.",
  feature: "checkins",
  kind: "read",
  usedBy: "screen",
  input: z.object({}),
  output: z.object({
    rows: z.array(
      z.object({ id: z.uuid(), who: z.string(), mine: z.boolean(), time: z.string(), today: z.boolean(), feeling: z.string(), note: z.string(), date: z.string() }),
    ),
  }),
});

export const checkInTool = defineTool({
  name: "check_in",
  description: "Answer today's check-in with one press.",
  feature: "checkins",
  kind: "save",
  usedBy: "screen",
  input: z.object({ feeling: z.enum(["great", "good", "okay", "not_good"]), note: z.string().max(400).nullish() }),
  output: saved,
});

export const planCheckinTool = defineTool({
  name: "plan_checkin",
  description: "Start or change the person's own daily check-in: its time, who may see the answers, and whether they are told if it is missed.",
  feature: "checkins",
  kind: "save",
  usedBy: "screen",
  input: z.object({ time: z.string().max(5), seen_by: z.array(z.uuid()).max(20), tell_if_missed: z.boolean().optional() }),
  output: saved,
});

/* The family page */

export const createVoteTool = defineTool({
  name: "create_vote",
  description: "Ask people to choose between two or more things, such as what to eat on Sunday. Returns its id for see_vote and cast_vote.",
  feature: "family",
  kind: "save",
  usedBy: "agent",
  makes: true,
  input: z.object({ question: z.string().min(1).max(200), options: z.array(z.string().min(1).max(120)).min(2).max(12), share_with: shareWith }),
  output: saved,
});

export const seeVoteTool = defineTool({
  name: "see_vote",
  description: "One vote: its question, and each choice with how many picked it and who.",
  feature: "family",
  kind: "read",
  usedBy: "screen",
  input: z.object({ id: z.uuid() }),
  output: z.object({
    question: z.string(),
    closed: z.boolean(),
    rows: z.array(z.object({ name: z.string(), count: z.number(), who: z.string(), mine: z.boolean() })),
  }),
});

export const castVoteTool = defineTool({
  name: "cast_vote",
  description: "Pick one choice in a vote. `option` is the row's name. Picking again changes it.",
  feature: "family",
  kind: "save",
  usedBy: "screen",
  input: z.object({ id: z.uuid(), option: z.string().max(120) }),
  output: saved,
});

export const familyNewsTool = defineTool({
  name: "family_news",
  description: "What the family shared lately, newest first: who, their words, and the title of what they shared.",
  feature: "family",
  kind: "read",
  usedBy: "screen",
  input: z.object({}),
  output: z.object({ rows: z.array(z.object({ id: z.uuid(), by: z.string(), text: z.string(), title: z.string(), at: z.string() })) }),
});
