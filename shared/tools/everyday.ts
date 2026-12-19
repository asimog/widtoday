import { z } from "zod/v4";
import { COMING, PERIODS } from "@/shared/days";
import { repeatRule } from "@/shared/repeat";
import { defineTool, saved, shareWith } from "./define";

const day = z.iso.date().describe("like 2026-12-16");
const rowId = z.object({ id: z.uuid().describe("the row's id") });
const typedDay = z
  .string()
  .nullish()
  .transform((value) => value?.trim() || null)
  .pipe(z.iso.date().nullable())
  .describe("like 2026-12-16; blank or left out means today or no day");
const person = z
  .union([z.uuid(), z.literal("")])
  .nullish()
  .transform((value) => value || null)
  .describe("the person's id; blank means nobody in particular");

/* People */

export const listPeopleTool = defineTool({
  name: "list_people",
  description: "Everyone in the household, for choosing someone.",
  feature: "household",
  kind: "read",
  usedBy: "screen",
  input: z.object({}),
  output: z.object({ rows: z.array(z.object({ id: z.uuid(), name: z.string(), role: z.string(), me: z.boolean() })) }),
});

/* Tasks */

const taskRow = z.object({
  id: z.uuid(),
  name: z.string(),
  note: z.string().nullable(),
  who: z.string(),
  mine: z.boolean(),
  day: z.string(),
  date: z.string().nullable(),
  late: z.boolean(),
  done: z.boolean(),
  repeats: z.string().nullable(),
});
const newTask = z.object({
  name: z.string().min(1).max(160),
  note: z.string().max(500).nullish(),
  person: z.uuid().nullish().describe("the id of who does it. Always give it when the request says who. Leave it out only when anyone may do it"),
  turns: z.array(z.uuid()).min(2).optional().describe("people who take turns, instead of person, when it repeats"),
  due: day.nullish(),
  repeats: repeatRule.nullish(),
});

export const createTaskListTool = defineTool({
  name: "create_task_list",
  description:
    "Make a list of jobs for people to do, such as chores, with the first jobs on it. Whoever is given a job can " +
    "open the list and sees only their own part, so they don't need to be in share_with. Returns its id.",
  feature: "tasks",
  kind: "save",
  usedBy: "agent",
  makes: true,
  input: z.object({ name: z.string().min(1).max(80), tasks: z.array(newTask).max(40).optional(), share_with: shareWith }),
  output: z.object({ id: z.uuid(), name: z.string() }),
});

export const listTasksTool = defineTool({
  name: "list_tasks",
  description:
    "Jobs on one list, as this person may see them, undone first. `who` is the name of whoever does it, or Anyone. " +
    "`day` is when it is due, in words. Without a period, a repeating job has one row, for the next time.",
  feature: "tasks",
  kind: "read",
  usedBy: "screen",
  input: z.object({ list: z.uuid(), period: z.enum(COMING).optional() }),
  output: z.object({ rows: z.array(taskRow) }),
});

export const myTasksTool = defineTool({
  name: "my_tasks",
  description: "Every job given to the person looking, from all lists, undone first.",
  feature: "tasks",
  kind: "read",
  usedBy: "screen",
  input: z.object({ period: z.enum(COMING).optional() }),
  output: z.object({ rows: z.array(taskRow) }),
});

export const addTaskTool = defineTool({
  name: "add_task",
  description: "Add one job to a list, and give it to someone if wanted.",
  feature: "tasks",
  kind: "save",
  usedBy: "screen",
  input: z.object({ list: z.uuid(), name: z.string().max(160), person, due: typedDay, repeats: repeatRule.nullish() }),
  output: saved,
});

export const giveTaskTool = defineTool({
  name: "give_task",
  description: "Give a job to someone else, or to nobody in particular.",
  feature: "tasks",
  kind: "save",
  usedBy: "screen",
  input: rowId.extend({ person }),
  output: saved,
});

export const tickTaskTool = defineTool({
  name: "tick_task",
  description: "Tick a job as done, or untick it. For a repeating job, pass the row's `date`.",
  feature: "tasks",
  kind: "save",
  usedBy: "screen",
  input: rowId.extend({ date: typedDay }),
  output: saved,
});

export const removeTaskTool = defineTool({
  name: "remove_task",
  description: "Take a job off its list.",
  feature: "tasks",
  kind: "save",
  usedBy: "screen",
  input: rowId,
  output: saved,
});

/* Events */

const kind = z.enum(["event", "birthday", "anniversary", "appointment"]);

export const createEventTool = defineTool({
  name: "create_event",
  description: "Put one event, birthday or appointment on the calendar. A birthday's date may include the year they were born.",
  feature: "events",
  kind: "save",
  usedBy: "agent",
  makes: true,
  input: z.object({
    name: z.string().min(1).max(160),
    date: day,
    kind: kind.optional(),
    until: day.nullish().describe("the last day, if it is longer than a day"),
    time: z.iso.time({ precision: -1 }).nullish().describe("like 17:30"),
    place: z.string().max(160).nullish(),
    note: z.string().max(500).nullish(),
    repeats: repeatRule.nullish(),
    share_with: shareWith,
  }),
  output: saved,
});

export const listEventsTool = defineTool({
  name: "list_events",
  description:
    "What is on the calendar that this person may see, soonest first. `day` is the date in words, `days_away` counts " +
    "down, and `years` is the age or number of years for a birthday or anniversary. Without a period: the next 30 days.",
  feature: "events",
  kind: "read",
  usedBy: "screen",
  input: z.object({ period: z.enum(COMING).optional() }),
  output: z.object({
    rows: z.array(
      z.object({
        id: z.uuid(),
        name: z.string(),
        kind,
        day: z.string(),
        date: z.string(),
        time: z.string().nullable(),
        place: z.string().nullable(),
        note: z.string().nullable(),
        days_away: z.number(),
        years: z.number().nullable(),
        repeats: z.string().nullable(),
        mine: z.boolean(),
      }),
    ),
  }),
});

export const addEventTool = defineTool({
  name: "add_event",
  description: 'Add one event from a screen. `who` is "me" for only them, or "everyone" for the household.',
  feature: "events",
  kind: "save",
  usedBy: "screen",
  input: z.object({
    name: z.string().max(160),
    date: day,
    time: z
      .string()
      .nullish()
      .transform((value) => value?.trim() || null)
      .pipe(z.iso.time({ precision: -1 }).nullable()),
    place: z.string().max(160).nullish(),
    who: z.enum(["me", "everyone"]).optional(),
  }),
  output: saved,
});

export const removeEventTool = defineTool({
  name: "remove_event",
  description: "Take one of this person's own events off the calendar. It can be brought back.",
  feature: "events",
  kind: "save",
  usedBy: "screen",
  input: rowId,
  output: saved,
});

export const freeDaysTool = defineTool({
  name: "free_days",
  description: "Days coming up with nothing on them, from the events this person may see.",
  feature: "events",
  kind: "read",
  usedBy: "screen",
  input: z.object({ period: z.enum(COMING).optional() }),
  output: z.object({ rows: z.array(z.object({ day: z.string(), date: z.string() })) }),
});

/* Money */

const moneyKind = z
  .enum(["income", "bill", "spending", "saving", "loan", "paid_back"])
  .describe("bill: regular and fixed. spending: one-off. loan: a repayment. paid_back: one person paying another back");
const newMoney = z.object({
  kind: moneyKind,
  name: z.string().min(1).max(160),
  amount: z.number().positive(),
  category: z.string().max(60).nullish().describe("such as Food or Home"),
  date: day.nullish(),
  repeats: repeatRule.nullish(),
  paid_by: z.uuid().nullish().describe("who paid, or who earned it"),
  shared_by: z.array(z.uuid()).optional().describe("who it was for, split equally; for paid_back, the one person who was paid"),
});

export const createMoneyBookTool = defineTool({
  name: "create_money_book",
  description: "Make a place to keep money records, such as household expenses or a trip, with any amounts the request gives. Returns its id.",
  feature: "expenses",
  kind: "save",
  usedBy: "agent",
  makes: true,
  input: z.object({ name: z.string().min(1).max(80), entries: z.array(newMoney).max(60).optional(), share_with: shareWith }),
  output: z.object({ id: z.uuid(), name: z.string() }),
});

export const listMoneyTool = defineTool({
  name: "list_money",
  description: "Each amount in one money book, newest first. Something that repeats, such as rent, has a row each time.",
  feature: "expenses",
  kind: "read",
  usedBy: "screen",
  input: z.object({ book: z.uuid(), period: z.enum(PERIODS).optional() }),
  output: z.object({
    rows: z.array(
      z.object({
        id: z.uuid(),
        kind: moneyKind,
        name: z.string(),
        category: z.string(),
        amount: z.number(),
        day: z.string(),
        date: z.string(),
        paid_by: z.string(),
        shared_by: z.string(),
        repeats: z.string().nullable(),
        to_check: z.string().describe("parts read from a photo that nobody has checked yet"),
      }),
    ),
  }),
});

export const moneySummaryTool = defineTool({
  name: "money_summary",
  description: "Totals for one money book: what came in, what was spent and saved, what is left, and a row for each category.",
  feature: "expenses",
  kind: "read",
  usedBy: "screen",
  input: z.object({ book: z.uuid(), period: z.enum(PERIODS).optional() }),
  output: z.object({
    income: z.number(),
    spent: z.number(),
    saved: z.number(),
    left: z.number(),
    rows: z.array(z.object({ name: z.string(), amount: z.number() })),
  }),
});

export const whoOwesTool = defineTool({
  name: "who_owes",
  description: "Who should pay whom, and how much, to settle up one money book. No rows means nobody owes anything.",
  feature: "expenses",
  kind: "read",
  usedBy: "screen",
  input: z.object({ book: z.uuid() }),
  output: z.object({
    rows: z.array(z.object({ from: z.string(), to: z.string(), from_id: z.uuid(), to_id: z.uuid(), amount: z.number() })),
  }),
});

export const addMoneyTool = defineTool({
  name: "add_money",
  description: "Add one amount to a money book. Text from a TextBox is fine for the amount.",
  feature: "expenses",
  kind: "save",
  usedBy: "screen",
  input: z.object({
    book: z.uuid(),
    kind: moneyKind,
    name: z.string().max(160),
    amount: z.union([z.number(), z.string().max(30)]),
    category: z.string().max(60).nullish(),
    date: typedDay,
    paid_by: person,
    shared_by: z.array(z.uuid()).optional(),
  }),
  output: saved,
});

export const removeMoneyTool = defineTool({
  name: "remove_money",
  description: "Remove one amount from a money book.",
  feature: "expenses",
  kind: "save",
  usedBy: "screen",
  input: rowId,
  output: saved,
});
