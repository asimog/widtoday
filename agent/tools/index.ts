import type { z } from "zod/v4";
import * as lists from "@/server/records/lists";
import * as trackers from "@/server/records/trackers";
import type { Person, Session } from "@/server/people";
import type { Database } from "@/server/platform/database";
import { featuresFor, type Action, type Call } from "@/server/permissions/guard";
import { NotFound, NotValid } from "@/server/permissions/refusals";
import * as tools from "@/shared/tools";
import type { Tool } from "@/shared/tools";

type Versions = Record<string, number>;
type Work = {
  tool: Tool;
  action: Action<never>;
  run: (session: Session, input: never, call: Call) => Promise<unknown>;
};

/** Joins a tool's description to the guarded function that does it. */
function work<Input extends z.ZodObject, Output extends z.ZodObject, Result>(
  tool: Tool<Input, Output>,
  does: {
    (session: Session, input: z.output<Input>, call?: Call): Promise<Result>;
    action: Action<z.output<Input>>;
  },
  shape: (result: Result) => unknown = (result) => result,
): Work {
  if (does.action.kind !== tool.kind || does.action.feature !== tool.feature) {
    throw new Error(`${tool.name} and its action don't match.`);
  }
  return {
    tool: tool as unknown as Tool,
    action: does.action as Action<never>,
    run: async (session, input, call) => shape(await does(session, input, call)),
  };
}

const rows = (found: unknown[]) => ({ rows: found });

export const toolWork: Work[] = [
  work(tools.createListTool, lists.createList),
  work(tools.listItemsTool, lists.itemsOfList, rows),
  work(tools.addItemTool, lists.addItem),
  work(tools.toggleItemTool, lists.toggleItem),
  work(tools.removeItemTool, lists.removeItem),
  work(tools.createTrackerTool, trackers.createTracker),
  work(tools.trackerEntriesTool, trackers.entriesOfTracker, rows),
  work(tools.addEntryTool, trackers.addEntry),
  work(tools.removeEntryTool, trackers.removeEntry),
];

/** The tools this person may use now. Anything else is never mentioned to them or their AI. */
export async function toolsFor(db: Database, person: Person, usedBy: Tool["usedBy"]): Promise<Tool[]> {
  const mine = new Set((await featuresFor(db, person)).filter((each) => each.answer !== "off").map((each) => each.id));
  return toolWork
    .filter(({ tool, action }) => tool.usedBy === usedBy && mine.has(tool.feature) && (!action.roles || action.roles.includes(person.role)))
    .map(({ tool }) => tool);
}

/** Tools an already made screen may need, including reads of a feature that is now off. */
export async function toolNamesToOpen(db: Database, person: Person): Promise<string[]> {
  const mine = new Map((await featuresFor(db, person)).map((each) => [each.id, each.answer !== "off"]));
  return toolWork
    .filter(({ tool, action }) => tool.usedBy === "screen" && (!action.roles || action.roles.includes(person.role)))
    .filter(({ tool }) => (tool.kind === "read" ? mine.has(tool.feature) : mine.get(tool.feature)))
    .map(({ tool }) => tool.name);
}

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

function withoutVersions(result: unknown): unknown {
  if (Array.isArray(result)) return result.map(withoutVersions);
  if (!result || typeof result !== "object") return result;
  return Object.fromEntries(
    Object.entries(result)
      .filter(([key]) => key !== "version")
      .map(([key, value]) => [key, withoutVersions(value)]),
  );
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
  const given = found.tool.input.safeParse(input);
  if (!given.success) throw new NotValid("That couldn't be used. Check it and try again.");
  const result = await found.run(session, given.data as never, call);
  return { result: found.tool.output.parse(withoutVersions(result)), versions: versionsIn(result) };
}
