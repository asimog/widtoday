import { createHash } from "node:crypto";
import { and, eq, gte, inArray, lt, sql } from "drizzle-orm";
import { env } from "@/config/env";
import { limits } from "@/config/limits";
import { logFailure } from "@/server/log";
import { lockHousehold, type Person } from "@/server/people";
import { RUNS_HOUSEHOLD } from "@/server/people/manage";
import { guarded } from "@/server/permissions/guard";
import { NotFound } from "@/server/permissions/refusals";
import { database, type Database } from "@/server/platform/database";
import { files as store } from "@/server/platform/files";
import { makePicture, priceOf, readAloud, studioIsSet } from "@/server/platform/studio";
import { wordsForPart } from "@/server/records/stories";
import { chosen } from "@/server/safety";
import { madeFiles } from "./tables";

type Kind = "picture" | "narration";
const keyOf = (file: { id: string; householdId: string }) => `${file.householdId}/${file.id}/made`;
const mostFor = (kind: Kind) => (kind === "picture" ? limits().pictureMonthlySpend : limits().narrationMonthlySpend);

/** Set up, with a price and a limit, and turned on for this person by whoever runs the home. */
export async function mayUseStudio(db: Database, person: Pick<Person, "id" | "household">, kind: Kind) {
  if (!studioIsSet(kind) || priceOf(kind, "") === null || mostFor(kind) === null) return false;
  return (await chosen(db, person.household.id, kind === "picture" ? "ai_pictures" : "ai_narration", person.id)) ?? false;
}

async function spent(db: Database, householdId: string, kind: Kind) {
  const [sum] = await db
    .select({ dollars: sql<number>`coalesce(sum(${madeFiles.dollars}), 0)::float8` })
    .from(madeFiles)
    .where(and(env().sampleFamily ? undefined : eq(madeFiles.householdId, householdId), eq(madeFiles.kind, kind), gte(madeFiles.at, sql`date_trunc('month', now())`)));
  return sum!.dollars;
}

const LOOKS: Record<string, string> = {
  storybook: "A warm picture book illustration in soft watercolour", cinematic: "A cinematic painted illustration with gentle light", dream: "A quiet ink drawing with a little watercolour",
  retro: "8-bit pixel art with a small palette", console: "A white-on-black scratchboard drawing",
};

/**
 * Finds what was made before, or holds back its price. The words come from the story itself, so nothing
 * sent by a browser can be turned into a picture.
 */
const begin = guarded(
  { name: "make_for_story", feature: "household", kind: "save", touches: async (input: { story: string; part: string; kind: Kind; scene?: string }) => ({ id: input.story, access: "see" }) },
  async ({ db, person }, { story, part, kind, scene }) => {
    if (!(await mayUseStudio(db, person, kind))) return null;
    const found = await wordsForPart(db, person, { id: story, key: part });
    if (!found) throw new NotFound();
    if (kind === "picture" && (!scene || !found.pictures.includes(scene))) throw new NotFound();
    const words = kind === "narration" ? found.narrative : `${LOOKS[found.theme] ?? LOOKS.storybook}, with no writing in it: ${scene}`;
    const hash = createHash("sha256").update(words).digest("hex");
    const same = and(eq(madeFiles.thingId, story), eq(madeFiles.kind, kind), eq(madeFiles.hash, hash));
    const [before] = await db.select().from(madeFiles).where(same);
    const stuck = before?.state === "making" && before.at.getTime() < Date.now() - 5 * 60 * 1000;
    // Something that failed isn't tried, and paid for, again and again.
    const tryAgain = stuck || (before?.state === "failed" && before.at.getTime() < Date.now() - 60 * 60 * 1000);
    if (before && !tryAgain) return { file: before, words: null };
    await lockHousehold(db, person.household.id);
    if (env().sampleFamily) await db.execute(sql`select pg_advisory_xact_lock(hashtext('widtoday-spending'))`);
    const dollars = priceOf(kind, words)!;
    if ((await spent(db, person.household.id, kind)) + dollars > mostFor(kind)!) return null;
    if (before) await db.delete(madeFiles).where(eq(madeFiles.id, before.id));
    const [file] = await db
      .insert(madeFiles)
      .values({ householdId: person.household.id, personId: person.id, thingId: story, kind, hash, dollars })
      .onConflictDoNothing()
      .returning();
    return file ? { file, words } : null;
  },
);

/**
 * A picture or a reading for part of a story. Null when the service is off, at its limit, busy with the
 * same one or not working: whoever asked then shows the drawing or uses the browser's voice.
 */
export async function madeForStory(session: Parameters<typeof begin>[0], input: Parameters<typeof begin>[1]) {
  const begun = await begin(session, input);
  if (!begun) return null;
  const { file, words } = begun;
  if (words) {
    const db = await database();
    try {
      const made = input.kind === "picture" ? await makePicture(words) : await readAloud(words);
      await store().put(keyOf(file), made.body, made.type);
      await db.update(madeFiles).set({ state: "ready", type: made.type }).where(eq(madeFiles.id, file.id));
      return made;
    } catch (error) {
      logFailure(input.kind === "picture" ? "Making a picture" : "Reading aloud", error);
      await db.update(madeFiles).set({ state: "failed", dollars: 0 }).where(eq(madeFiles.id, file.id));
      return null;
    }
  }
  if (file.state !== "ready") return null;
  const kept = await store().read(keyOf(file));
  return kept && { body: new Uint8Array(await new Response(kept.body).arrayBuffer()), type: file.type! };
}

/** What each service has cost this month, for the people who run the home. Left out when it isn't set up. */
export const seeStudio = guarded({ name: "see_studio", feature: "household", kind: "read", roles: RUNS_HOUSEHOLD }, async ({ db, person }) => {
  const about = async (kind: Kind) =>
    studioIsSet(kind) && priceOf(kind, "") !== null && mostFor(kind) !== null ? { dollars: await spent(db, person.household.id, kind), most: mostFor(kind)! } : null;
  return { pictures: await about("picture"), narration: await about("narration") };
});

async function remove(db: Database, found: { id: string; householdId: string }[]) {
  for (const file of found) await store().remove(keyOf(file));
  if (found.length) await db.delete(madeFiles).where(inArray(madeFiles.id, found.map((each) => each.id)));
  return { removed: found.length };
}

/** Part of the daily tidy. They can be made again, so old ones don't fill the store. What they cost stays counted for the month. */
export async function tidyMade() {
  const db = await database();
  const old = await db
    .select({ id: madeFiles.id, householdId: madeFiles.householdId })
    .from(madeFiles)
    .where(lt(madeFiles.at, sql`now() - make_interval(days => ${limits().madeFileDays})`))
    .limit(limits().rowsPerQuery);
  return remove(db, old);
}

/** Every file made for one home, for when a visitor's copy of the sample family is taken away. */
export const removeMadeFor = async (db: Database, householdId: string) =>
  remove(db, await db.select({ id: madeFiles.id, householdId: madeFiles.householdId }).from(madeFiles).where(eq(madeFiles.householdId, householdId)));
