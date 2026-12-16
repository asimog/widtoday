import { and, desc, eq } from "drizzle-orm";
import { limits } from "@/config/limits";
import { createThing, guarded, hasAccess, type Context } from "@/server/permissions/guard";
import { NotFound, NotValid } from "@/server/permissions/refusals";
import type { Share } from "@/server/permissions/sharing";
import { index } from "@/server/search/entries";
import { creationKinds, KINDS, type CreationKind } from "@/shared/creations";
import { collected, creations } from "./tables";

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

/** Nobody can put something in that they can't see themselves, such as someone's private photo. */
async function mustSee({ db, person }: Context, details: unknown, already: string[] = []) {
  for (const id of new Set(idsIn(details))) {
    if (!already.includes(id) && !(await hasAccess(db, person, id, "see"))) throw new NotFound();
  }
}

/**
 * Leaves out anything inside that this person may not see, so a private photo in a shared album
 * shows only to those it belongs to or was shared with.
 */
async function onlyWhatTheySee({ db, person }: Context, value: unknown): Promise<unknown> {
  if (typeof value === "string") return ID.test(value) && !(await hasAccess(db, person, value, "see")) ? undefined : value;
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

/** The same four actions for every kind: make, list, change and open. */
function actionsFor(kind: CreationKind) {
  const { feature, plural } = creationKinds[kind];
  const spoken = kind === "object" ? "treasured object" : kind;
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
        await context.db.insert(creations).values({ id, kind, name, details });
        await index(context, { id, kind, title: name, words: wordsIn(details) });
        return { id, name };
      },
    ),

    list: guarded({ name: `see_${plural}`, feature, kind: "read" }, async (context) => {
      const { db, mayUse } = context;
      const found = await db
        .select()
        .from(creations)
        .where(and(eq(creations.kind, kind), mayUse(creations.id, "see")))
        .orderBy(desc(creations.changedAt))
        .limit(limits().itemsPerPage);
      return Promise.all(
        found.map(async ({ id, name, details, version }) => ({
          ...((await onlyWhatTheySee(context, details)) as Record<string, unknown>),
          id,
          name,
          version,
        })),
      );
    }),

    open: guarded(
      { name: `open_${kind}`, feature, kind: "read", touches: async (input: { id: string }) => ({ id: input.id, access: "see" }) },
      async (context, { id }) => {
        const [found] = await context.db.select().from(creations).where(and(eq(creations.id, id), eq(creations.kind, kind)));
        if (!found) throw new NotFound();
        const details = (await onlyWhatTheySee(context, found.details)) as Record<string, unknown>;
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
        const details = read(kind, { ...found.details, ...input.details });
        await mustSee(context, input.details ?? {}, idsIn(found.details));
        const name = input.name?.trim() || found.name;
        const version = found.version + 1;
        await db.update(creations).set({ name, details, version, changedAt: new Date() }).where(eq(creations.id, input.id));
        await index(context, { id: input.id, kind, title: name, words: wordsIn(details) });
        return { id: input.id, version };
      },
    ),
  };
}

export const creationActions = Object.fromEntries(KINDS.map((kind) => [kind, actionsFor(kind)])) as Record<
  CreationKind,
  ReturnType<typeof actionsFor>
>;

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
