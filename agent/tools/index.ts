import type { z } from "zod/v4";
import { limits } from "@/config/limits";
import { myFiles } from "@/server/files";
import { householdPeople, personOf, type Person, type Session } from "@/server/people";
import { listHousehold } from "@/server/people/manage";
import { database, type Database } from "@/server/platform/database";
import { featuresFor, hasAccess, type Action, type Call } from "@/server/permissions/guard";
import { NotFound, NotValid } from "@/server/permissions/refusals";
import { putAway } from "@/server/permissions/sharing";
import { castVote, familyStorybook, feed, makeVote, messagesWith, peopleInChat, seeVote, sharedBetween, type ChatWith } from "@/server/family";
import { myThings } from "@/server/programs";
import { addRelative, familyTimeline, familyTree, recordFamily, relatePeople } from "@/server/records/history";
import { checkIn, planCheckin, seeCheckins } from "@/server/records/checkins";
import { addMedicine, checkMedicine, dosesToday, listMedicines, markDose } from "@/server/records/medicines";
import { addReminder, listReminders } from "@/server/reminders";
import { collect, creationActions, myCollection, routineToday, tickStep } from "@/server/records/creations";
import * as events from "@/server/records/events";
import * as expenses from "@/server/records/expenses";
import { lookUpFact } from "@/server/records/facts";
import * as lists from "@/server/records/lists";
import { listDuties } from "@/server/records/duties";
import { householdKnows } from "@/server/records/continuity";
import { remember } from "@/server/records/memory";
import { myStories, startStory } from "@/server/records/stories";
import { weatherIn } from "@/server/records/weather";
import * as tasks from "@/server/records/tasks";
import * as trackers from "@/server/records/trackers";
import { blockedIn, type Safety } from "@/server/safety";
import { lookUp } from "@/server/search/web";
import { KINDS } from "@/shared/creations";
import * as tools from "@/shared/tools";
import type { Tool } from "@/shared/tools";

type Versions = Record<string, number>;
type Work = {
  tool: Tool;
  action: Action<never>;
  run: (session: Session, input: never, call: Call) => Promise<unknown>;
};
type Guarded<Input, Result> = {
  (session: Session, input: Input, call?: Call): Promise<Result>;
  action: Action<Input>;
};

/** Joins a tool's description to the guarded function that does it. */
function work<Input extends z.ZodObject, Output extends z.ZodObject, Given, Result>(
  tool: Tool<Input, Output>,
  does: Guarded<Given, Result>,
  {
    shape = (result) => result,
    given = (input) => input as unknown as Given,
  }: { shape?: (result: Result) => unknown; given?: (input: z.output<Input>) => Given } = {},
): Work {
  if (does.action.kind !== tool.kind) throw new Error(`${tool.name} and its action don't match.`);
  return {
    tool: tool as unknown as Tool,
    action: does.action as Action<never>,
    run: async (session, input, call) => shape(await does(session, given(input), call)),
  };
}

/** A screen offers two choices: only me, or everyone at home. */
const withWho = ({ who, ...input }: Record<string, unknown>) =>
  ({ ...input, share_with: who === "everyone" ? [{ person: "everyone", can: "see" }] : [] }) as never;

const rows = { shape: (found: unknown) => ({ rows: found }) };

export const toolWork: Work[] = [
  work(tools.listPeopleTool, listHousehold, rows),

  work(tools.createListTool, lists.createList),
  work(tools.listItemsTool, lists.itemsOfList, rows),
  work(tools.addItemTool, lists.addItem),
  work(tools.toggleItemTool, lists.toggleItem),
  work(tools.removeItemTool, lists.removeItem),

  work(tools.createTrackerTool, trackers.createTracker),
  work(tools.trackerEntriesTool, trackers.entriesOfTracker, rows),
  work(tools.addEntryTool, trackers.addEntry),
  work(tools.removeEntryTool, trackers.removeEntry),

  work(tools.createTaskListTool, tasks.createTaskList),
  work(tools.listTasksTool, tasks.tasksOfList, rows),
  work(tools.myTasksTool, tasks.myTasks, rows),
  work(tools.addTaskTool, tasks.addTask),
  work(tools.giveTaskTool, tasks.giveTask),
  work(tools.tickTaskTool, tasks.tickTask),
  work(tools.removeTaskTool, tasks.removeTask),

  work(tools.createEventTool, events.addEvent),
  work(tools.listEventsTool, events.eventsIn, rows),
  work(tools.addEventTool, events.addEvent, {
    given: ({ who, ...event }) => ({ ...event, share_with: who === "everyone" ? [{ person: "everyone", can: "see" as const }] : [] }),
  }),
  work(tools.removeEventTool, putAway),
  work(tools.freeDaysTool, events.freeDays, rows),

  work(tools.createMoneyBookTool, expenses.createMoneyBook),
  work(tools.listMoneyTool, expenses.entriesOfBook, rows),
  work(tools.moneySummaryTool, expenses.moneySummary),
  work(tools.whoOwesTool, expenses.moneyOwed, rows),
  work(tools.addMoneyTool, expenses.addMoney),
  work(tools.removeMoneyTool, expenses.removeMoney),

  ...KINDS.flatMap((kind) => [
    work(tools.creationTools[kind].make, creationActions[kind].make),
    work(tools.creationTools[kind].list, creationActions[kind].list, rows),
    work(tools.creationTools[kind].change, creationActions[kind].change),
    ...(tools.creationTools[kind].add ? [work(tools.creationTools[kind].add, creationActions[kind].make, { given: withWho })] : []),
  ]),
  work(tools.tickStepTool, tickStep),
  work(tools.routineTodayTool, routineToday, { ...rows, given: ({ routine }) => ({ id: routine }) }),
  work(tools.startStoryTool, startStory),
  work(tools.listStoriesTool, myStories, rows),
  work(tools.lookUpMoleculeTool, lookUpFact, { given: ({ name }) => ({ kind: "molecule", name }) }),
  work(tools.trustedFactTool, lookUpFact),
  work(tools.collectTool, collect),
  work(tools.listCollectionTool, myCollection, rows),
  work(tools.listPhotosTool, myFiles, { ...rows, given: () => ({ kinds: ["photo" as const, "drawing" as const] }) }),

  work(tools.createReminderTool, addReminder),
  work(tools.addReminderTool, addReminder),
  work(tools.listRemindersTool, listReminders, rows),
  work(tools.removeReminderTool, putAway),

  work(tools.listMedicinesTool, listMedicines, rows),
  work(tools.dosesTodayTool, dosesToday, rows),
  work(tools.addMedicineTool, addMedicine),
  work(tools.markDoseTool, markDose),
  work(tools.checkMedicineTool, checkMedicine),

  work(tools.seeCheckinsTool, seeCheckins, rows),
  work(tools.checkInTool, checkIn),
  work(tools.planCheckinTool, planCheckin),

  work(tools.createVoteTool, makeVote),
  work(tools.seeVoteTool, seeVote),
  work(tools.castVoteTool, castVote),
  work(tools.familyNewsTool, feed, {
    given: () => ({}),
    shape: ({ posts }) => ({ rows: posts.map(({ id, by, text, about, at }) => ({ id, by, text, title: about?.title ?? "", at })) }),
  }),

  work(tools.familyTreeTool, familyTree, rows),
  work(tools.familyTimelineTool, familyTimeline, rows),
  work(tools.addRelativeTool, addRelative),
  work(tools.relatePeopleTool, relatePeople),
  work(tools.recordFamilyTool, recordFamily),
  work(tools.sharedWithPersonTool, sharedBetween, rows),
  work(tools.messagesWithTool, messagesWith, rows),
  work(tools.familyStorybookTool, familyStorybook, rows),
  work(tools.myThingsTool, myThings, rows),
  work(tools.householdKnowsTool, householdKnows, rows),
  work(tools.listDutiesTool, listDuties, rows),

  work(tools.weatherTool, weatherIn),
  work(tools.searchWebTool, lookUp, rows),
  work(tools.webResultsTool, lookUp, rows),
  work(tools.rememberTool, remember),
];

const allowedFor = (person: Person, { action }: Work) => !action.roles || action.roles.includes(person.role);

/** The tools this person may use now. Anything else is never mentioned to them or their AI. */
export async function toolsFor(db: Database, person: Person, usedBy: Tool["usedBy"]): Promise<Tool[]> {
  const mine = new Set((await featuresFor(db, person)).filter((each) => each.answer !== "off").map((each) => each.id));
  return toolWork
    .filter((each) => each.tool.usedBy === usedBy && mine.has(each.tool.feature) && allowedFor(person, each))
    .map(({ tool }) => tool);
}

/** Tools an already made screen may need, including reads of a feature that is now off. */
export async function toolNamesToOpen(db: Database, person: Person): Promise<string[]> {
  // What a child doesn't start with still works on things that were given to them.
  const mine = new Map((await featuresFor(db, person)).map((each) => [each.id, each.answer !== "off" || !each.chosen]));
  return toolWork
    .filter((each) => each.tool.usedBy === "screen" && allowedFor(person, each))
    .filter(({ tool }) => (tool.kind === "read" ? mine.has(tool.feature) : mine.get(tool.feature)))
    .map(({ tool }) => tool.name);
}

/** Messages, documents and private planning never stay in a browser. */
const NEVER_KEPT = ["family", "documents", "planning"];
export const mayBeKept = (name: string) => {
  const tool = toolWork.find((each) => each.tool.name === name && each.tool.usedBy === "screen")?.tool;
  return tool?.kind === "read" && !NEVER_KEPT.includes(tool.feature);
};

/** Collects the version of every record in an answer, so a later save can say what it was based on. */
function versionsIn(result: unknown, found: Versions = {}): Versions {
  if (Array.isArray(result)) result.forEach((each) => versionsIn(each, found));
  else if (result && typeof result === "object") {
    const { id, version } = result as { id?: unknown; version?: unknown };
    if (typeof id === "string" && typeof version === "number") found[id] = version;
    Object.values(result).forEach((each) => versionsIn(each, found));
  }
  return found;
}

function withoutBlanks(input: unknown): unknown {
  const { details } = (input ?? {}) as { details?: unknown };
  if (!details || typeof details !== "object" || Array.isArray(details)) return input;
  const blank = (value: unknown) => value === "" || value === null;
  const kept = Object.entries(details).flatMap(([key, value]) => {
    if (blank(value)) return [];
    if (!Array.isArray(value)) return [[key, value]];
    const full = value.filter((each) => !blank(each));
    return full.length ? [[key, full]] : [];
  });
  return { ...(input as object), details: Object.fromEntries(kept) };
}

/**
 * The screen read tools the AI may call while it writes, to see what the records look like. Each is a
 * read-only copy: it runs the screen's own tool, as the person asking, with the same guards, and returns
 * only what that tool returns.
 *
 * Separation & boundaries:
 * - Browser offline storage (`mayBeKept`) still excludes `family`, `documents` and `planning`.
 * - `planning` is never readable by the AI's general `read_` tools.
 * - `documents` metadata (`list_document_records`, never file contents) and non-message `family` reads
 *   are allowed, and filtered to what everyone in `chat` may see when asked in a shared chat.
 * - `messages_with` (1:1 messages) and strictly personal reads (`my_tasks`, `doses_today`) are never
 *   available inside a shared chat (`chat !== null`), and `messages_with` is offered only when asked
 *   about messages or updating a screen that already uses it.
 */
export const READ_PREFIX = "read_";
const NEVER_AI_READ = new Set(["planning"]);
const PERSONAL_ONLY_READS = new Set(["messages_with", "my_tasks", "doses_today"]);
const ABOUT_MESSAGES = /\b(messages?|chat(s|ted|ting)?|texted|said to|talked to|wrote to|between me and|between us|conversation)\b/i;
const THING_ROW_READS = new Set([
  "family_news",
  "family_storybook",
  "shared_with_person",
  "list_events",
  "list_reminders",
  "list_medicines",
  "list_photos",
  "list_stories",
  "my_things",
  "see_checkins",
  "household_knows",
  ...Object.values(tools.creationTools).map((each) => each.list.name),
]);
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const readableByAI = (tool: Tool) => tool.usedBy === "screen" && tool.kind === "read" && !NEVER_AI_READ.has(tool.feature);

export function readableFor(tool: Tool, { chat, request, beforeSource }: { chat: ChatWith | null; request: string; beforeSource?: string }): boolean {
  if (!readableByAI(tool)) return false;
  if (chat && PERSONAL_ONLY_READS.has(tool.name)) return false;
  if (tool.name === "messages_with") {
    return ABOUT_MESSAGES.test(request) || Boolean(beforeSource?.includes(`"${tool.name}"`));
  }
  return true;
}

/** Runs a screen read tool for the AI while enforcing shared-chat intersection, child safety, and hidden words. */
export async function runAIRead(
  session: Session,
  tool: Tool,
  input: Record<string, unknown>,
  options: { chat: ChatWith | null; safety: Safety | null; hiddenWords: string[] },
): Promise<unknown> {
  if (!readableByAI(tool)) throw new NotFound();
  if (options.chat && PERSONAL_ONLY_READS.has(tool.name)) throw new NotFound();

  const hidden = options.hiddenWords.map((word) => word.toLowerCase()).filter(Boolean);
  const textSafe = (value: unknown) => {
    const text = typeof value === "string" ? value : JSON.stringify(value ?? "");
    if (blockedIn(text, options.safety).length) return false;
    const lower = text.toLowerCase();
    return !hidden.some((word) => lower.includes(word));
  };

  let allSee: ((id: string) => Promise<boolean>) | null = null;
  if (options.chat) {
    const db = await database();
    const person = await personOf(db, session);
    if (!person) throw new NotFound();
    const chatIds = await peopleInChat(session, { chat: options.chat });
    const everyone = await householdPeople(db, person.household.id);
    const others = everyone.filter((each) => chatIds.includes(each.id) && each.id !== person.id).map((each) => ({ ...person, ...each }));
    allSee = async (id: string) => {
      if (!UUID_RE.test(id)) return false;
      return (await Promise.all(others.map((other) => hasAccess(db, other, id, "see")))).every(Boolean);
    };
    if (tool.name === "shared_with_person" && (typeof input.person !== "string" || !chatIds.includes(input.person))) {
      throw new NotFound();
    }
    for (const key of ["id", "list", "book", "tracker", "routine"] as const) {
      const value = input[key];
      if (typeof value === "string" && UUID_RE.test(value) && !(await allSee(value))) throw new NotFound();
    }
  }

  const { result } = await runTool(session, "screen", tool.name, input);
  if (!result || typeof result !== "object") return result;

  const record = result as Record<string, unknown>;
  const { rows, ...rest } = record;
  if (Object.keys(rest).length && !textSafe(rest)) throw new NotFound();
  if (!Array.isArray(rows)) return result;

  const safeRows: unknown[] = [];
  for (const row of rows) {
    if (!textSafe(row)) continue;
    if (allSee && row && typeof row === "object") {
      const item = row as { id?: unknown; kind?: unknown };
      if (THING_ROW_READS.has(tool.name)) {
        const baseId = typeof item.id === "string" ? item.id.split(":")[0]! : "";
        if (!baseId || !(await allSee(baseId))) continue;
      } else if (tool.name === "family_timeline" && item.kind !== "birth") {
        if (typeof item.id !== "string" || !(await allSee(item.id))) continue;
      } else if (tool.name === "list_duties") {
        if (!["care", "pet", "home"].includes(String(item.kind ?? "")) || typeof item.id !== "string" || !(await allSee(item.id))) continue;
      }
      // Strip attached file/recording ids that not everyone in the chat may see.
      const cleaned = { ...(row as Record<string, unknown>) };
      for (const field of ["file", "recording"] as const) {
        const id = cleaned[field];
        if (typeof id === "string" && UUID_RE.test(id) && !(await allSee(id))) delete cleaned[field];
      }
      safeRows.push(cleaned);
      continue;
    }
    safeRows.push(row);
  }

  if (tool.name === "messages_with") {
    const { aiReadMessages, aiReadMessageCharacters } = limits();
    const bounded = safeRows.slice(-aiReadMessages).map((row) => {
      const item = row as { id: string; by: string; mine: boolean; text: string };
      return { ...item, text: item.text.slice(0, aiReadMessageCharacters) };
    });
    return { ...rest, rows: bounded };
  }
  return { ...rest, rows: safeRows };
}

/** Runs a tool by name for whoever the session belongs to. Every check happens inside. */
export async function runTool(
  session: Session,
  usedBy: Tool["usedBy"],
  name: string,
  input: unknown,
  call: Call = {},
): Promise<{ result: unknown; versions: Versions }> {
  const found = toolWork.find(({ tool }) => tool.name === name && tool.usedBy === usedBy);
  if (!found) throw new NotFound();
  // A box or a photo someone left empty on a screen is the same as not giving it.
  const given = found.tool.input.safeParse(usedBy === "screen" && name.startsWith("add_") ? withoutBlanks(input) : input);
  if (!given.success) {
    const wrong = [...new Set(given.error.issues.map((issue) => String(issue.path[0] ?? "")))].filter(Boolean).join(", ");
    throw new NotValid(wrong ? `Check the ${wrong.replaceAll("_", " ")} and try again.` : "That couldn't be used. Check it and try again.");
  }
  const result = await found.run(session, given.data as never, call);
  // Only what the description promises goes out. Versions travel beside it, not inside.
  return { result: found.tool.output.parse(result), versions: versionsIn(result) };
}
