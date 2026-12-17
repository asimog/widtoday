import { and, desc, eq, getTableColumns, sql } from "drizzle-orm";
import { limits } from "@/config/limits";
import { householdPeople, namesOf } from "@/server/people";
import { createThing, guarded, hasAccess, type Context } from "@/server/permissions/guard";
import { NotFound, NotValid } from "@/server/permissions/refusals";
import type { Share } from "@/server/permissions/sharing";
import { index } from "@/server/search/entries";
import { canEncrypt, seal, unseal } from "@/server/platform/secrets";
import { creationKinds, isSealed, KINDS, namedBeside, peopleIn, spokenName, type CreationKind } from "@/shared/creations";
import { todayIn } from "@/shared/days";
import { collected, creations, routineDone } from "./tables";

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Every id inside some details, such as the photos in an album. */
function idsIn(value: unknown): string[] {
  if (typeof value === "string") return ID.test(value) ? [value] : [];
  if (value && typeof value === "object") return Object.values(value).flatMap(idsIn);
  return [];
}

function wordsIn(value: unknown): string[] {
  if (typeof value === "string") return ID.test(value) ? [] : [value];
  if (value && typeof value === "object") return Object.values(value).flatMap(wordsIn);
  return [];
}

function read(kind: CreationKind, given: unknown) {
  const result = creationKinds[kind].details.safeParse(given);
  if (!result.success) {
    const where = [...new Set(result.error.issues.map((issue) => issue.path.join(" ")))].filter(Boolean).join(", ");
    throw new NotValid(`Part of this couldn't be used${where ? `: ${where}` : ""}.`);
  }
  return result.data as Record<string, unknown>;
}

type Details = Record<string, unknown>;

/** How details are kept: encrypted for health, papers and planning, plain for the rest. */
function keep(kind: CreationKind, details: Details): Details {
  if (!isSealed(kind)) return details;
  if (!canEncrypt()) throw new NotValid("This can't be kept safely here yet. The person who runs this home needs to set that up.");
  return { sealed: seal(details) };
}
const opened = (kind: CreationKind, kept: Details) => (isSealed(kind) ? (unseal(kept.sealed as string) as Details) : kept);

/** Nobody can put something in that they can't see themselves, such as someone's private photo. */
async function mustSee({ db, person }: Context, details: unknown, already: string[] = []) {
  const people = new Set((await householdPeople(db, person.household.id)).map((each) => each.id));
  for (const id of new Set(idsIn(details))) {
    if (people.has(id)) continue;
    if (!already.includes(id) && !(await hasAccess(db, person, id, "see"))) throw new NotFound();
  }
}

/**
 * Leaves out anything inside that this person may not see, so a private photo in a shared album
 * shows only to those it belongs to or was shared with.
 */
async function onlyWhatTheySee({ db, person }: Context, value: unknown): Promise<unknown> {
  if (typeof value === "string") {
    if (!ID.test(value) || (await hasAccess(db, person, value, "see"))) return value;
    return (await namesOf(db, [value])).has(value) ? value : undefined;
  }
  if (Array.isArray(value)) {
    const kept = await Promise.all(value.map((each) => onlyWhatTheySee({ db, person } as Context, each)));
    return kept.filter((each, at) => each !== undefined && !(value[at]?.file && !(each as { file?: string }).file));
  }
  if (value && typeof value === "object") {
    const entries = await Promise.all(
      Object.entries(value).map(async ([key, each]) => [key, await onlyWhatTheySee({ db, person } as Context, each)] as const),
    );
    return Object.fromEntries(entries.filter(([, each]) => each !== undefined));
  }
  return value;
}

/** Everything of one kind this person may see, newest first, without what is inside it that they may not. */
export async function keptOf(context: Context, kind: CreationKind, most = limits().itemsPerPage) {
  const { db, mayUse } = context;
  const found = await db
    .select({ ...getTableColumns(creations), mine: sql<boolean>`${mayUse(creations.id, "own")}`, mayChange: sql<boolean>`${mayUse(creations.id, "change")}` })
    .from(creations)
    .where(and(eq(creations.kind, kind), mayUse(creations.id, "see")))
    .orderBy(desc(creations.changedAt))
    .limit(most);
  const who = peopleIn(kind);
  const names = who.length ? new Map((await householdPeople(db, context.person.household.id)).map((each) => [each.id, each.name])) : new Map<string, string>();
  /** Their names beside their ids, so a card can say who without looking anyone up. */
  const named = (details: Details) =>
    Object.fromEntries(who.flatMap((each) => {
      const value = details[each.key];
      const found = [value].flat().flatMap((id) => names.get(String(id)) ?? []);
      return value === undefined ? [] : [[namedBeside(each), each.many ? found : (found[0] ?? "")]];
    }));
  return Promise.all(
    found.map(async ({ id, name, details, version, mine, mayChange }) => ({
      ...((await onlyWhatTheySee(context, opened(kind, details))) as Details),
      ...named(opened(kind, details)),
      id,
      name,
      version,
      mine,
      mayChange,
    })),
  );
}

/** The same four actions for every kind: make, list, change and open. */
function actionsFor(kind: CreationKind) {
  const { feature, plural } = creationKinds[kind];
  const spoken = spokenName(kind);
  return {
    make: guarded(
      {
        name: `make_${kind}`,
        feature,
        kind: "save",
        begins: {
          what: (input: { name: string; details: Record<string, unknown>; share_with?: Share[] }) => `make ${/^[aeiou]/.test(spoken) ? "an" : "a"} ${spoken} called "${input.name}"`,
          affects: (input) => (input.share_with ?? []).map((share) => share.person),
        },
      },
      async (context, input) => {
        const name = input.name.trim();
        if (!name) throw new NotValid("Give it a name first.");
        const details = read(kind, input.details);
        await mustSee(context, details);
        const id = await createThing(context, kind, input.share_with);
        await context.db.insert(creations).values({ id, kind, name, details: keep(kind, details) });
        await index(context, { id, kind, title: name, words: isSealed(kind) ? [] : wordsIn(details) });
        return { id, name };
      },
    ),

    list: guarded({ name: `see_${plural}`, feature, kind: "read" }, (context) => keptOf(context, kind)),

    open: guarded(
      { name: `open_${kind}`, feature, kind: "read", touches: async (input: { id: string }) => ({ id: input.id, access: "see" }) },
      async (context, { id }) => {
        const [found] = await context.db.select().from(creations).where(and(eq(creations.id, id), eq(creations.kind, kind)));
        if (!found) throw new NotFound();
        const details = (await onlyWhatTheySee(context, opened(kind, found.details))) as Details;
        return { ...details, id, name: found.name, version: found.version };
      },
    ),

    /** Changes it everywhere it appears, for good. A story's own notes on a character are kept with the story. */
    change: guarded(
      {
        name: `change_${kind}`,
        feature,
        kind: "save",
        touches: async (input: { id: string; name?: string; details?: Record<string, unknown> }) => ({ id: input.id, access: "change" }),
      },
      async (context, input) => {
        const { db, expectVersion } = context;
        const [found] = await db.select().from(creations).where(and(eq(creations.id, input.id), eq(creations.kind, kind))).for("update");
        if (!found) throw new NotFound();
        expectVersion(input.id, found.version);
        const before = opened(kind, found.details);
        // Null takes something away, so a wrong allergy doesn't stay after it is rubbed out.
        const details = read(kind, Object.fromEntries(Object.entries({ ...before, ...input.details }).filter(([, value]) => value !== null)));
        await mustSee(context, input.details ?? {}, idsIn(before));
        const name = input.name?.trim() || found.name;
        const version = found.version + 1;
        await db.update(creations).set({ name, details: keep(kind, details), version, changedAt: new Date() }).where(eq(creations.id, input.id));
        await index(context, { id: input.id, kind, title: name, words: isSealed(kind) ? [] : wordsIn(details) });
        return { id: input.id, version };
      },
    ),
  };
}

export const creationActions = Object.fromEntries(KINDS.map((kind) => [kind, actionsFor(kind)])) as Record<
  CreationKind,
  ReturnType<typeof actionsFor>
>;

/**
 * Ticks one step of a dream, a career track or a project, or unticks it. Anyone who may add to it can.
 * A routine starts again each day, so its ticks belong to a person and a day.
 */
export const tickStep = guarded(
  {
    name: "tick_step",
    feature: "household",
    kind: "save",
    touches: async (input: { id: string; step: number }) => ({ id: input.id, access: "see" }),
  },
  async (context, { id, step }) => {
    const { db, person } = context;
    const [found] = await db.select().from(creations).where(eq(creations.id, id)).for("update");
    const kind = found?.kind as CreationKind;
    const steps = found && (opened(kind, found.details).steps as { name: string; done?: boolean }[] | undefined);
    if (!found || !steps?.[step]) throw new NotFound();
    if (kind === "routine") {
      const tick = { routineId: id, personId: person.id, step, day: todayIn(person.household.timeZone) };
      const [undone] = await db
        .delete(routineDone)
        .where(and(eq(routineDone.routineId, id), eq(routineDone.personId, person.id), eq(routineDone.step, step), eq(routineDone.day, tick.day)))
        .returning({ step: routineDone.step });
      if (!undone) await db.insert(routineDone).values(tick);
      return { id };
    }
    if (kind === "quest" || !(await hasAccess(db, person, id, "add"))) throw new NotFound();
    context.expectVersion(id, found.version);
    const next = steps.map((each, at) => (at === step ? { ...each, done: !each.done } : each));
    const version = found.version + 1;
    await db
      .update(creations)
      .set({ details: keep(kind, { ...opened(kind, found.details), steps: next }), version, changedAt: new Date() })
      .where(eq(creations.id, id));
    return { id, version };
  },
);

/** One routine for today, with what this person has ticked. */
export const routineToday = guarded(
  { name: "see_routine", feature: "routines", kind: "read", touches: async (input: { id: string }) => ({ id: input.id, access: "see" }) },
  async ({ db, person }, { id }) => {
    const [found] = await db.select().from(creations).where(and(eq(creations.id, id), eq(creations.kind, "routine")));
    if (!found) throw new NotFound();
    const day = todayIn(person.household.timeZone);
    const ticked = await db
      .select({ step: routineDone.step })
      .from(routineDone)
      .where(and(eq(routineDone.routineId, id), eq(routineDone.personId, person.id), eq(routineDone.day, day)));
    const done = new Set(ticked.map((each) => each.step));
    return (found.details.steps as { name: string; time?: string }[]).map((each, step) => ({
      id, step, name: each.name, time: each.time ?? "", done: done.has(step),
    }));
  },
);

/** Keeps something someone found or earned. Finding it again changes nothing. */
export const collect = guarded(
  { name: "collect", feature: "collections", kind: "save" },
  async (context, input: { kind: string; key: string; name: string; thing?: string | null; details?: Record<string, unknown> }) => {
    const { db, person } = context;
    if (input.thing && !(await hasAccess(db, person, input.thing, "see"))) throw new NotFound();
    const [added] = await db
      .insert(collected)
      .values({
        personId: person.id,
        kind: input.kind,
        key: input.key.trim().toLowerCase(),
        name: input.name.trim(),
        thingId: input.thing,
        details: input.details ?? {},
      })
      .onConflictDoNothing()
      .returning({ id: collected.id });
    return { isNew: Boolean(added) };
  },
);

export const myCollection = guarded(
  { name: "see_collection", feature: "collections", kind: "read" },
  ({ db, person }, { kind }: { kind?: string }) =>
    db
      .select({ id: collected.id, kind: collected.kind, key: collected.key, name: collected.name, thing: collected.thingId, details: collected.details })
      .from(collected)
      .where(and(eq(collected.personId, person.id), kind ? eq(collected.kind, kind) : undefined))
      .orderBy(desc(collected.at))
      .limit(limits().rowsPerQuery),
);
