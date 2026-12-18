import { and, asc, count, desc, eq, inArray } from "drizzle-orm";
import { limits } from "@/config/limits";
import { begin, checkStory, choicesAt, partOf, take } from "@/server/engines/choices";
import { createThing, guarded, hasAccess, type Context } from "@/server/permissions/guard";
import { NotFound, NotValid } from "@/server/permissions/refusals";
import type { Share } from "@/server/permissions/sharing";
import type { Person } from "@/server/people";
import type { Database } from "@/server/platform/database";
import { libraryVersion, wordsIn, type CheckedProgram } from "@/server/programs/check";
import { placeOf, placesIn, putPlace } from "@/server/programs/progress";
import { index, titlesOf } from "@/server/search/entries";
import { madeFrom } from "@/server/records/links";
import { keptOf } from "@/server/records/creations";
import { blockedIn, safetyFor } from "@/server/safety";
import { coverIn, storyState, type StoryShape, type StoryState, type Theme } from "@/shared/stories";
import { stories, storyParts } from "./tables";

const feature = "stories";
const at = (access: "see" | "change") => async (input: { id: string }) => ({ id: input.id, access });

async function storyOf({ db }: Context, id: string, lock = false) {
  const query = db.select().from(stories).where(eq(stories.id, id));
  const [story] = lock ? await query.for("update") : await query;
  if (!story) throw new NotFound();
  return story;
}

const mustFinish = (problems: string[]) => {
  if (problems.length) throw new NotValid(`This story doesn't hold together yet. ${problems.slice(0, 8).join(" ")}`);
};

/**
 * Starts a story. A playable one brings its whole shape, and is refused unless every way through it
 * can reach an ending. The parts are written later, as readers get to them.
 */
export const startStory = guarded(
  {
    name: "start_story",
    feature,
    kind: "save",
    begins: {
      what: (input: { title: string; theme: Theme; shape?: StoryShape; share_with?: Share[]; length?: number; beats?: string[] }) => `start a story called "${input.title}"`,
      affects: (input) => (input.share_with ?? []).map((share) => share.person),
    },
  },
  async (context, { title, theme, shape, share_with, length, beats }) => {
    const name = title.trim();
    if (!name) throw new NotValid("Give the story a name first.");
    if (shape) mustFinish(checkStory(shape));
    const id = await createThing(context, "story", share_with);
    await context.db.insert(stories).values({ id, title: name, theme, kind: shape ? "playable" : "told", shape, length: length ?? null, beats: beats ?? null });
    await index(context, { id, kind: "story", title: name, words: shape?.parts.map((part) => part.outline) });
    return { id, title: name, kind: shape ? ("playable" as const) : ("told" as const) };
  },
);

/**
 * Changes a story from here on. Nobody's progress is reset, and the new shape is refused if it would
 * leave anyone who is part-way through with no way to finish.
 */
export const changeStory = guarded(
  {
    name: "change_story",
    feature,
    kind: "save",
    touches: (input: { id: string; title?: string; theme?: Theme; shape?: StoryShape }) => at("change")(input),
  },
  async (context, { id, title, theme, shape }) => {
    const story = await storyOf(context, id, true);
    context.expectVersion(id, story.version);
    if (shape) {
      if (story.kind !== "playable") throw new NotValid("This story is told, not played. Make a playable one from it instead.");
      const readers = (await placesIn(context, id)).map((state) => storyState.safeParse(state)).flatMap((each) => (each.success ? [each.data] : []));
      // Someone else may be reading a part the new shape left out. Their way on is kept for them.
      for (const { at } of readers) shape = withRest(shape, story.shape!, at);
      mustFinish(checkStory(shape, readers));
    }
    const version = story.version + 1;
    const name = title?.trim() || story.title;
    await context.db
      .update(stories)
      .set({ title: name, theme: theme ?? story.theme, shape: shape ?? story.shape, version, changedAt: new Date() })
      .where(eq(stories.id, id));
    await index(context, { id, kind: "story", title: name, words: (shape ?? story.shape)?.parts.map((part) => part.outline) });
    return { id, version };
  },
);

/** Adds back an old part, and everything it leads to, if the new shape has no such place. */
function withRest(shape: StoryShape, old: StoryShape, at: string): StoryShape {
  const parts = [...shape.parts];
  const queue = [at];
  for (const key of queue) {
    if (parts.some((part) => part.key === key)) continue;
    const part = partOf(old, key);
    if (!part) continue;
    parts.push(part);
    queue.push(...part.choices.map((choice) => choice.to));
  }
  return { ...shape, parts };
}

/** The whole plan and what this reader carries, for changing a story from where they are. */
export const whereReaderIs = guarded(
  { name: "see_story_plan", feature, kind: "read", touches: (input: Reading) => at("change")(input) },
  async (context, reading) => {
    const story = await storyOf(context, reading.id);
    if (!story.shape) throw new NotFound();
    const state = ((await placeOf(context, reading))?.state as StoryState | undefined) ?? begin(story.shape);
    return { shape: story.shape, has: state.has };
  },
);

/** Keeps a written part. Writing one again replaces its words and never moves a reader. */
export const writePart = guarded(
  {
    name: "write_part",
    feature,
    kind: "save",
    // Anyone who may read it can cause the next part to be written by getting there.
    touches: (input: { id: string; key: string; narrative: string; scene?: CheckedProgram | null }) => at("see")(input),
  },
  async (context, { id, key, narrative, scene }) => {
    const { db } = context;
    const story = await storyOf(context, id, true);
    const words = narrative.trim();
    if (!words) throw new NotValid("A part needs some words.");
    if (words.length > limits().partCharacters) throw new NotValid("That part is too long. Tell it in fewer words.");
    const place = story.shape ? story.shape.parts.findIndex((part) => part.key === key) : Number(key);
    if (story.shape ? place < 0 : !Number.isInteger(place) || place < 1) throw new NotFound();
    if (!story.shape) {
      const [written] = await db.select({ count: count() }).from(storyParts).where(eq(storyParts.storyId, id));
      if (place > written!.count + 1) throw new NotValid("Parts are written in order.");
    }
    const [before] = await db.select().from(storyParts).where(and(eq(storyParts.storyId, id), eq(storyParts.key, key)));
    // Only someone who may change the story can replace words that are still right for it.
    if (before?.writtenFor === story.version && !(await hasAccess(db, context.person, id, "change"))) throw new NotFound();
    const part = { narrative: words, scene: scene ?? null, library: scene ? libraryVersion : null, writtenFor: story.version };
    await db
      .insert(storyParts)
      .values({ storyId: id, key, place, ...part })
      .onConflictDoUpdate({ target: [storyParts.storyId, storyParts.key], set: part });
    return { id, key };
  },
);

type Reading = { id: string; together?: boolean };

/** The voice behind a memory, exactly as it was recorded, if this person may hear it. */
async function recordingOf(context: Context, id: string) {
  const found = (await keptOf(context, "memory", limits().rowsPerQuery)).find((each) => each.id === id) as { recording?: string } | undefined;
  return found?.recording ?? null;
}

/** Opens a story where this reader left it. `written` is false when the part still has to be written. */
/** A told story's plan, and how far it is written, for writing the next pages. */
export const toldPlan = guarded(
  { name: "see_told_plan", feature, kind: "read", touches: (input: { id: string }) => at("see")(input) },
  async (context, { id }) => {
    const story = await storyOf(context, id);
    if (story.shape) throw new NotValid("This story is played, not told.");
    const [part] = await context.db.select().from(storyParts).where(and(eq(storyParts.storyId, id), eq(storyParts.key, "1")));
    return { title: story.title, theme: story.theme, version: story.version, length: story.length, beats: story.beats ?? [], scene: part?.scene ?? null, narrative: part?.narrative ?? "" };
  },
);

/**
 * The next pages of a told story, as planned. Anyone who may read it brings them on by reading near
 * the end, so this needs only "see". The new program must keep every page the old one had.
 */
export const growTold = guarded(
  { name: "grow_told", feature, kind: "save", touches: (input: { id: string; narrative: string; scene: CheckedProgram; pages: number }) => at("see")(input) },
  async (context, { id, narrative, scene, pages }) => {
    const story = await storyOf(context, id, true);
    if (story.shape || !story.length) throw new NotValid("This story doesn't go on.");
    if (pages > story.length) throw new NotValid("That is more pages than the story has.");
    const [part] = await context.db.select().from(storyParts).where(and(eq(storyParts.storyId, id), eq(storyParts.key, "1")));
    if (!part?.scene) throw new NotFound();
    const words = narrative.trim();
    if (!words.startsWith(part.narrative.trim().slice(0, 200))) throw new NotValid("The pages already written must stay as they were.");
    if (words.length > limits().partCharacters) throw new NotValid("That story is too long.");
    await context.db.update(storyParts).set({ narrative: words, scene, library: libraryVersion }).where(and(eq(storyParts.storyId, id), eq(storyParts.key, "1")));
    return { id, pages };
  },
);

export const openStory = guarded(
  { name: "open_story", feature, kind: "read", touches: (input: Reading) => at("see")(input) },
  async (context, reading) => {
    const { db } = context;
    const story = await storyOf(context, reading.id);
    const place = await placeOf(context, reading);
    const behind = await madeFrom(context, story.id);
    const titles = await titlesOf(context, behind);
    const about = {
      id: story.id, title: story.title, kind: story.kind, theme: story.theme, version: story.version,
      mayChange: await hasAccess(db, context.person, story.id, "change"),
      from: await Promise.all(behind.flatMap((each) => titles.get(each) ?? []).map(async (each) => ({ ...each, recording: each.kind === "memory" ? await recordingOf(context, each.id) : null }))),
    };
    const safety = await safetyFor(db, context.person);
    const partAt = async (key: string) => {
      const [part] = await db.select().from(storyParts).where(and(eq(storyParts.storyId, story.id), eq(storyParts.key, key)));
      // The blocked subjects apply when something is shown, not only when it is made.
      if (part && blockedIn(`${story.title} ${part.narrative}`, safety).length) throw new NotValid("This story isn't one for you just now. Ask a grown-up about it.");
      return part ? { narrative: part.narrative, scene: part.scene, current: part.writtenFor === story.version } : null;
    };
    if (!story.shape) {
      const page = Number((place?.state as { page?: number } | undefined)?.page ?? 1);
      const [all] = await db.select({ count: count() }).from(storyParts).where(eq(storyParts.storyId, story.id));
      const part = await partAt(String(page));
      // A story written as one program keeps which of its own pages someone was on.
      const leaf = Number((place?.state as { leaf?: number } | undefined)?.leaf ?? 0);
      return { ...about, leaf, key: String(page), written: part !== null, part, parts: all!.count, choices: [], ended: false, has: [], placeVersion: place?.version ?? 0, length: story.length };
    }
    const state = (place?.state as StoryState | undefined) ?? begin(story.shape);
    const part = await partAt(state.at);
    return {
      ...about,
      leaf: 0,
      key: state.at,
      outline: partOf(story.shape, state.at)?.outline ?? "",
      written: part !== null,
      part,
      parts: story.shape.parts.length,
      choices: choicesAt(story.shape, state),
      ended: partOf(story.shape, state.at)?.ending ?? false,
      has: state.has.map((item) => story.shape!.items[item] ?? item),
      placeVersion: place?.version ?? 0,
      length: story.length,
    };
  },
);

/** A part's own words and what its pictures show, for reading it aloud or illustrating it. Whoever asks has already been checked. */
export async function wordsForPart(db: Database, person: Person, { id, key }: { id: string; key: string }) {
  const [found] = await db
    .select({ title: stories.title, theme: stories.theme, narrative: storyParts.narrative, scene: storyParts.scene })
    .from(storyParts)
    .innerJoin(stories, eq(stories.id, storyParts.storyId))
    .where(and(eq(storyParts.storyId, id), eq(storyParts.key, key)));
  if (!found || blockedIn(`${found.title} ${found.narrative}`, await safetyFor(db, person)).length) return null;
  return { theme: found.theme, narrative: found.narrative, pictures: wordsIn(found.scene ?? "") };
}

/**
 * The parts to write so this reader never waits: the one they are on, and the one behind each choice
 * they could take. One of those will be thrown away, and that is accepted.
 */
export const partsToWrite = guarded(
  { name: "see_parts_to_write", feature, kind: "read", touches: (input: Reading) => at("see")(input) },
  async (context, reading) => {
    const story = await storyOf(context, reading.id);
    const about = { title: story.title, about: story.shape?.about ?? "" };
    if (!story.shape) return { story: about, parts: [] };
    const shape = story.shape;
    const written = await context.db.select().from(storyParts).where(eq(storyParts.storyId, reading.id));
    const right = new Set(written.filter((part) => part.scene && part.writtenFor === story.version).map((part) => part.key));
    const now = ((await placeOf(context, reading))?.state as StoryState | undefined) ?? begin(shape);
    const ahead = choicesAt(shape, now).flatMap((choice) => {
      const next = choice.open ? take(shape, now, choice.id) : null;
      return next ? [next] : [];
    });
    const told = (state: StoryState) =>
      state.path.map((step) => {
        const [key, id] = step.split(".") as [string, string];
        const said = written.find((part) => part.key === key)?.narrative ?? partOf(shape, key)?.outline ?? "";
        return `${said} Then they chose: ${partOf(shape, key)?.choices.find((each) => each.id === id)?.label ?? ""}.`;
      });
    const seen = new Set<string>();
    const parts = [now, ...ahead].flatMap((state, index) => {
      const part = partOf(shape, state.at);
      if (!part || right.has(state.at) || seen.has(state.at)) return [];
      seen.add(state.at);
      return [{ key: part.key, now: index === 0, outline: part.outline, ending: part.ending ?? false, choices: part.choices.map(({ id, label }) => ({ id, label })), before: told(state), has: state.has.map((item) => shape.items[item] ?? item) }];
    });
    return { story: about, parts };
  },
);

/** Takes a choice. The engine decides what happens, and the reader's place is saved before the next part opens. */
export const choose = guarded(
  {
    name: "take_choice",
    feature: "household",
    kind: "save",
    touches: (input: Reading & { choice: string; placeVersion: number }) => at("see")(input),
  },
  async (context, { choice, placeVersion, ...reading }) => {
    const story = await storyOf(context, reading.id);
    if (!story.shape) throw new NotFound();
    const place = await placeOf(context, reading, true);
    const next = take(story.shape, (place?.state as StoryState | undefined) ?? begin(story.shape), choice);
    if (!next) throw new NotValid("That isn't something you can do right now.");
    const { version } = await putPlace(context, reading, next, placeVersion);
    return { key: next.at, ended: partOf(story.shape, next.at)?.ending ?? false, placeVersion: version };
  },
);

/** Turns to a page of a story that is told. */
export const turnTo = guarded(
  {
    name: "turn_page",
    feature: "household",
    kind: "save",
    touches: (input: Reading & { page: number; placeVersion: number }) => at("see")(input),
  },
  async (context, { page, placeVersion, ...reading }) => {
    const story = await storyOf(context, reading.id);
    const [written] = await context.db.select({ count: count() }).from(storyParts).where(eq(storyParts.storyId, reading.id));
    if (story.shape || !Number.isInteger(page) || page < 1 || page > written!.count + 1) throw new NotFound();
    const { version } = await putPlace(context, reading, { page }, placeVersion);
    return { page, placeVersion: version };
  },
);

/** The parts a reader has been through, in order, for retelling or making a book. */
export const storySoFar = guarded(
  { name: "see_story_so_far", feature, kind: "read", touches: (input: Reading) => at("see")(input) },
  async (context, reading) => {
    const story = await storyOf(context, reading.id);
    const parts = await context.db.select().from(storyParts).where(eq(storyParts.storyId, reading.id)).orderBy(asc(storyParts.place));
    if (!story.shape) return parts.map(({ key, narrative }) => ({ key, narrative, chose: null as string | null }));
    const state = (await placeOf(context, reading))?.state as StoryState | undefined;
    const steps = [...(state?.path ?? []).map((step) => step.split(".") as [string, string]), [state?.at ?? story.shape.start, ""] as [string, string]];
    return steps.flatMap(([key, id]) => {
      const part = parts.find((each) => each.key === key);
      const chose = state?.said?.[`${key}.${id}`] ?? partOf(story.shape!, key)?.choices.find((each) => each.id === id)?.label ?? null;
      return part ? [{ key, narrative: part.narrative, chose }] : [];
    });
  },
);

/** Every page as it was written, for paper. An adventure gives the parts this reader went through. */
export const storyToPrint = guarded(
  { name: "see_story_to_print", feature, kind: "read", touches: (input: { id: string }) => at("see")(input) },
  async (context, reading) => {
    const story = await storyOf(context, reading.id);
    const parts = await context.db.select().from(storyParts).where(eq(storyParts.storyId, reading.id)).orderBy(asc(storyParts.place));
    const state = story.shape && (((await placeOf(context, reading))?.state as StoryState | undefined) ?? begin(story.shape));
    const way = state ? [...state.path.map((step) => step.split(".")[0]!), state.at] : parts.map((part) => part.key);
    const shown = way.flatMap((key) => parts.find((part) => part.key === key) ?? []);
    const safety = await safetyFor(context.db, context.person);
    if (blockedIn(`${story.title} ${shown.map((part) => part.narrative).join(" ")}`, safety).length) throw new NotValid("This story isn't one for you just now. Ask a grown-up about it.");
    return { id: story.id, title: story.title, theme: story.theme, parts: shown.flatMap((part) => (part.scene ? [{ key: part.key, scene: part.scene }] : [])) };
  },
);

export const myStories = guarded({ name: "see_stories", feature, kind: "read" }, async ({ db, mayUse }, { ids }: { ids?: string[] }) => {
  const found = await db
    .select({ id: stories.id, title: stories.title, kind: stories.kind, theme: stories.theme, shape: stories.shape })
    .from(stories)
    .where(and(mayUse(stories.id, "see"), ids ? inArray(stories.id, ids) : undefined))
    .orderBy(desc(stories.changedAt))
    .limit(limits().itemsPerPage);
  const firsts = found.length ? await db.select({ id: storyParts.storyId, key: storyParts.key, scene: storyParts.scene }).from(storyParts).where(and(inArray(storyParts.storyId, found.map((each) => each.id)), inArray(storyParts.key, [...new Set(found.map((each) => each.shape?.start ?? "1"))]))) : [];
  return found.map(({ shape, ...story }) => ({ ...story, cover: coverIn(firsts.find((each) => each.id === story.id && each.key === (shape?.start ?? "1"))?.scene) }));
});
