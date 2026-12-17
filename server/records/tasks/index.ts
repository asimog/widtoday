import { and, asc, eq, inArray, isNull } from "drizzle-orm";
import { limits } from "@/config/limits";
import { householdPeople, namesOf } from "@/server/people";
import type { Database } from "@/server/platform/database";
import { createThing, guarded, hasAccess, shareIfNeeded, type Context } from "@/server/permissions/guard";
import { NotFound, NotValid } from "@/server/permissions/refusals";
import type { Share } from "@/server/permissions/sharing";
import { index } from "@/server/search/entries";
import { dayInWords, daysOf, todayIn, type Period } from "@/shared/days";
import { addDays, daysItFallsOn, repeatInWords, turnOn, type RepeatRule } from "@/shared/repeat";
import { taskDone, taskLists, tasks } from "./tables";

const feature = "tasks";
const NO_DAY = "0001-01-01";

type Task = typeof tasks.$inferSelect;
export type NewTask = {
  name: string;
  note?: string | null;
  person?: string | null;
  turns?: string[];
  due?: string | null;
  repeats?: RepeatRule | null;
};

/** Sees every task on a list: whoever owns it, or may change it. Everyone else sees their own part. */
const seesAll = ({ db, person }: Context, list: string) => hasAccess(db, person, list, "change");

/** Who does a task on one day. */
const doerOn = (task: Task, day: string) =>
  task.turns?.length && task.repeats && task.due
    ? task.turns[turnOn(task.due, task.repeats, day) % task.turns.length]!
    : task.doneBy;

const concerns = (task: Task, personId: string) =>
  task.setBy === personId || (task.turns?.length ? task.turns.includes(personId) : !task.doneBy || task.doneBy === personId);

async function listOf(id: string, db: Database) {
  const [task] = await db.select({ list: tasks.listId }).from(tasks).where(and(eq(tasks.id, id), isNull(tasks.deletedAt)));
  return task?.list ?? null;
}

/** A task this person may see. One that concerns only someone else looks the same as one that isn't there. */
async function taskFor(context: Context, id: string) {
  const [task] = await context.db.select().from(tasks).where(eq(tasks.id, id)).for("update");
  if (!task || task.deletedAt) throw new NotFound();
  const all = await seesAll(context, task.listId);
  if (!all && !concerns(task, context.person.id)) throw new NotFound();
  return { task, all };
}

/**
 * Giving tasks to someone else is for adults. A child can take one on, or leave it for anyone. The
 * person it is given to can then open the list, and sees only their own part of it.
 */
async function giveTo(context: Context, list: string, given: (string | null | undefined)[]) {
  const { db, person } = context;
  const wanted = [...new Set(given.filter((id): id is string => Boolean(id)))];
  const others = wanted.filter((id) => id !== person.id);
  if (!others.length) return;
  if (person.role === "child") throw new NotValid("Ask a grown-up to give jobs to other people.");
  const known = new Set((await householdPeople(db, person.household.id)).map((each) => each.id));
  if (others.some((id) => !known.has(id))) throw new NotFound();
  for (const id of others) await shareIfNeeded(context, list, id, "see");
}

function clean({ name, note, person, turns, due, repeats }: NewTask, today: string) {
  const words = name.trim();
  if (!words) throw new NotValid("Say what needs doing first.");
  if (turns?.length && !repeats) throw new NotValid("People can only take turns at something that repeats.");
  return {
    name: words,
    note: note?.trim() || null,
    doneBy: turns?.length ? null : (person ?? null),
    turns: turns?.length ? turns : null,
    // Something that repeats has to start on a day.
    due: due ?? (repeats ? today : null),
    repeats: repeats ?? null,
  };
}

export const myTaskLists = guarded({ name: "see_task_lists", feature, kind: "read" }, ({ db, mayUse }) =>
  db
    .select({ id: taskLists.id, name: taskLists.name })
    .from(taskLists)
    .where(mayUse(taskLists.id, "see"))
    .orderBy(asc(taskLists.name))
    .limit(limits().rowsPerQuery),
);

export const createTaskList = guarded(
  {
    name: "create_task_list",
    feature,
    kind: "save",
    begins: {
      what: (input: { name: string; tasks?: NewTask[]; share_with?: Share[] }) => `make a list of tasks called "${input.name}"`,
      affects: (input) => [
        ...(input.share_with ?? []).map((share) => share.person),
        ...(input.tasks ?? []).flatMap((task) => [task.person ?? [], task.turns ?? []].flat()),
      ],
    },
  },
  async (context, input) => {
    const name = input.name.trim();
    if (!name) throw new NotValid("Give it a name first.");
    const today = todayIn(context.person.household.timeZone);
    const id = await createThing(context, "task list", input.share_with);
    await context.db.insert(taskLists).values({ id, name });
    const given = (input.tasks ?? []).map((task) => clean(task, today));
    await giveTo(context, id, given.flatMap((task) => [task.doneBy, ...(task.turns ?? [])]));
    if (given.length) await context.db.insert(tasks).values(given.map((task) => ({ ...task, listId: id, setBy: context.person.id })));
    await index(context, { id, kind: "task list", title: name });
    return { id, name };
  },
);

export type TaskRow = {
  id: string;
  name: string;
  note: string | null;
  who: string;
  mine: boolean;
  date: string | null;
  day: string;
  late: boolean;
  done: boolean;
  repeats: string | null;
  list: string;
  version: number;
};

/** One row for each task, on the day it is next due. */
async function rowsFor(context: Context, found: Task[], period: Period | undefined, all: (list: string) => boolean): Promise<TaskRow[]> {
  const { db, person } = context;
  if (!found.length) return [];
  const today = todayIn(person.household.timeZone);
  const within = period && daysOf(period, today);
  const finished = await db.select().from(taskDone).where(inArray(taskDone.taskId, found.map((task) => task.id)));
  const doneOn = new Set(finished.map((each) => `${each.taskId} ${each.day}`));
  const rows: (TaskRow & { doer: string | null })[] = [];
  for (const task of found) {
    const row = (day: string | null) => {
      const done = doneOn.has(`${task.id} ${day ?? NO_DAY}`);
      const doer = day ? doerOn(task, day) : task.doneBy;
      if (!all(task.listId) && task.setBy !== person.id && doer !== null && doer !== person.id) return;
      rows.push({
        id: task.id,
        name: task.name,
        note: task.note,
        doer,
        who: "",
        mine: doer === person.id,
        date: day,
        day: day ? dayInWords(day, today) : "Any time",
        late: !done && day !== null && day < today,
        done,
        repeats: repeatInWords(task.repeats),
        list: task.listId,
        version: task.version,
      });
    };
    if (!task.repeats || !task.due) {
      if (!within || (task.due && task.due >= within.from && task.due <= within.to) || (task.due && task.due < today && !doneOn.has(`${task.id} ${task.due}`))) {
        row(task.due);
      }
      continue;
    }
    const from = within?.from ?? today;
    const days = daysItFallsOn(task.due, task.repeats, from, within?.to ?? addDays(today, 366));
    if (within) days.forEach(row);
    else {
      // Without a period: the one to do now, which is today's, or the next one coming.
      if (days[0]) row(days[0]);
    }
  }
  const names = await namesOf(db, rows.flatMap((each) => each.doer ?? []));
  return rows
    .map(({ doer, ...each }) => ({ ...each, who: doer ? (names.get(doer) ?? "") : "Anyone" }))
    .sort((a, b) => Number(a.done) - Number(b.done) || (a.date ?? "9999").localeCompare(b.date ?? "9999"));
}

/**
 * The tasks on one list, as this person may see them. Whoever runs the list sees them all. Anyone
 * else sees their own, the ones they set, and the ones anybody may do.
 */
export const tasksOfList = guarded(
  {
    name: "see_tasks",
    feature,
    kind: "read",
    touches: async (input: { list: string; period?: Period }) => ({ id: input.list, access: "see" }),
  },
  async (context, { list, period }) => {
    const all = await seesAll(context, list);
    const found = await context.db
      .select()
      .from(tasks)
      .where(and(eq(tasks.listId, list), isNull(tasks.deletedAt)))
      .orderBy(asc(tasks.createdAt))
      .limit(limits().rowsPerQuery);
    return rowsFor(context, found.filter((task) => all || concerns(task, context.person.id)), period, () => all);
  },
);

/** Everything given to the person asking, from every list. */
export const myTasks = guarded(
  { name: "see_my_tasks", feature, kind: "read" },
  async (context, { period }: { period?: Period }) => {
    const { db, person, mayUse } = context;
    const found = await db
      .select()
      .from(tasks)
      .where(and(isNull(tasks.deletedAt), mayUse(tasks.listId, "see")))
      .orderBy(asc(tasks.createdAt))
      .limit(limits().rowsPerQuery);
    const mine = found.filter((task) => (task.turns?.length ? task.turns.includes(person.id) : task.doneBy === person.id));
    return (await rowsFor(context, mine, period, () => false)).filter((row) => row.mine);
  },
);

/** Jobs this person was given that have come due and aren't done, each on the day it was due. */
export async function tasksDueFor(context: Context, from: string, to: string): Promise<{ id: string; name: string; date: string }[]> {
  const { db, person, mayUse } = context;
  const found = await db.select().from(tasks).where(and(isNull(tasks.deletedAt), mayUse(tasks.listId, "see"))).limit(limits().rowsPerQuery);
  const dated = found.flatMap((task) =>
    task.due
      ? daysItFallsOn(task.due, task.repeats, from, to)
          .filter((day) => doerOn(task, day) === person.id)
          .map((date) => ({ id: task.id, name: task.name, date }))
      : [],
  );
  if (!dated.length) return [];
  const finished = await db.select().from(taskDone).where(inArray(taskDone.taskId, dated.map((each) => each.id)));
  const done = new Set(finished.map((each) => `${each.taskId} ${each.day}`));
  return dated.filter((each) => !done.has(`${each.id} ${each.date}`));
}

/** Jobs that keep coming round, with who does each next and who else takes a turn. For private planning. */
export async function repeatingTasks({ db, mayUse }: Context, today: string) {
  const found = await db.select().from(tasks).where(and(isNull(tasks.deletedAt), mayUse(tasks.listId, "see"))).limit(limits().rowsPerQuery);
  return found.flatMap((task) => {
    const next = task.due && task.repeats ? daysItFallsOn(task.due, task.repeats, today, addDays(today, 366))[0] : undefined;
    if (!next) return [];
    const person = doerOn(task, next);
    return person ? [{ id: task.id, name: task.name, person, others: (task.turns ?? []).filter((id) => id !== person), next }] : [];
  });
}

export const addTask = guarded(
  {
    name: "add_task",
    feature,
    kind: "save",
    touches: async (input: NewTask & { list: string }) => ({ id: input.list, access: "add" }),
  },
  async (context, { list, ...given }) => {
    const task = clean(given, todayIn(context.person.household.timeZone));
    await giveTo(context, list, [task.doneBy, ...(task.turns ?? [])]);
    const [added] = await context.db
      .insert(tasks)
      .values({ ...task, listId: list, setBy: context.person.id })
      .returning({ id: tasks.id, version: tasks.version });
    return added!;
  },
);

/** Gives a task to someone, or to nobody in particular. */
export const giveTask = guarded(
  {
    name: "give_task",
    feature,
    kind: "save",
    touches: async (input: { id: string; person: string | null }, db) => {
      const list = await listOf(input.id, db);
      return list ? { id: list, access: "see" } : null;
    },
  },
  async (context, { id, person }) => {
    const { task, all } = await taskFor(context, id);
    // Someone who only sees their own part can take on a free task, and nothing else.
    const takingOn = person === context.person.id && !task.doneBy && !task.turns?.length;
    if (!all && task.setBy !== context.person.id && !takingOn) throw new NotFound();
    context.expectVersion(id, task.version);
    await giveTo(context, task.listId, [person]);
    const version = task.version + 1;
    await context.db.update(tasks).set({ doneBy: person, turns: null, version, changedAt: new Date() }).where(eq(tasks.id, id));
    return { id, version };
  },
);

/** Ticks a task, or unticks it. Anyone it concerns can, and so can whoever runs the list. */
export const tickTask = guarded(
  {
    name: "tick_task",
    feature,
    kind: "save",
    touches: async (input: { id: string; date?: string | null }, db) => {
      const list = await listOf(input.id, db);
      return list ? { id: list, access: "see" } : null;
    },
  },
  async (context, { id, date }) => {
    const { db, person, expectVersion } = context;
    const { task, all } = await taskFor(context, id);
    expectVersion(id, task.version);
    const today = todayIn(person.household.timeZone);
    let day = task.due ?? NO_DAY;
    if (task.repeats && task.due) {
      day = date ?? today;
      if (!daysItFallsOn(task.due, task.repeats, day, day).length) throw new NotValid("It isn't due on that day.");
      if (day > addDays(today, 1)) throw new NotValid("It's too early to tick that one.");
    }
    const doer = day === NO_DAY ? task.doneBy : doerOn(task, day);
    if (!all && doer && doer !== person.id && task.setBy !== person.id) throw new NotFound();
    const undone = await db
      .delete(taskDone)
      .where(and(eq(taskDone.taskId, id), eq(taskDone.day, day)))
      .returning({ id: taskDone.taskId });
    if (!undone.length) await db.insert(taskDone).values({ taskId: id, day, by: person.id });
    const version = task.version + 1;
    await db.update(tasks).set({ version, changedAt: new Date() }).where(eq(tasks.id, id));
    return { id, version };
  },
);

export const removeTask = guarded(
  {
    name: "remove_task",
    feature,
    kind: "save",
    touches: async (input: { id: string }, db) => {
      const list = await listOf(input.id, db);
      return list ? { id: list, access: "see" } : null;
    },
  },
  async (context, { id }) => {
    const { task, all } = await taskFor(context, id);
    if (!all && task.setBy !== context.person.id) throw new NotFound();
    context.expectVersion(id, task.version);
    await context.db.update(tasks).set({ deletedAt: new Date(), version: task.version + 1 }).where(eq(tasks.id, id));
    return { id };
  },
);
