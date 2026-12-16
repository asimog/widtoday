import { and, desc, eq, isNull } from "drizzle-orm";
import { limits } from "@/config/limits";
import { guarded, type Context } from "@/server/permissions/guard";
import { NotFound, NotValid, OutOfDate } from "@/server/permissions/refusals";
import { used } from "@/server/search/entries";
import { progress, savedPoints } from "./tables";

// Keeping your place always works, whatever features are on.
const feature = "household";
const see = async (input: { id: string }) => ({ id: input.id, access: "see" as const });

/**
 * Where someone is in something: values on a screen, a place in a story, choices made. It is kept
 * apart from how the thing looks and who it's shared with, with its own version, so changing one
 * never touches the others. `together` is one shared place for everyone using it together.
 */
export type Place = { id: string; together?: boolean };

const whose = (personId: string, { id, together }: Place) =>
  and(eq(progress.thingId, id), together ? isNull(progress.personId) : eq(progress.personId, personId));

/** For other parts, inside their own guarded action: where this person is. */
export async function placeOf({ db, person }: Context, place: Place, lock = false) {
  const query = db.select().from(progress).where(whose(person.id, place));
  const [found] = lock ? await query.for("update") : await query;
  return found ?? null;
}

/** Every place anyone has reached in something, kept points included. Never says whose. */
export async function placesIn({ db }: Context, thingId: string) {
  const now = await db.select({ state: progress.state }).from(progress).where(eq(progress.thingId, thingId));
  const kept = await db
    .select({ state: savedPoints.state })
    .from(savedPoints)
    .innerJoin(progress, eq(progress.id, savedPoints.progressId))
    .where(eq(progress.thingId, thingId));
  return [...now, ...kept].map((each) => each.state);
}

/** Saves a place. `version` is the one it was based on, or 0 the first time. */
export async function putPlace(context: Context, place: Place, state: Record<string, unknown>, version: number) {
  const { db, person } = context;
  if (JSON.stringify(state).length > limits().placeCharacters) throw new NotValid("There is too much here to keep your place.");
  const found = await placeOf(context, place, true);
  if ((found?.version ?? 0) !== version) throw new OutOfDate({ [place.id]: found?.version ?? 0 });
  const next = version + 1;
  if (found) {
    await db.update(progress).set({ state, version: next, changedAt: new Date() }).where(eq(progress.id, found.id));
  } else {
    const [added] = await db
      .insert(progress)
      .values({ thingId: place.id, personId: place.together ? null : person.id, state, version: next })
      .onConflictDoNothing()
      .returning({ id: progress.id });
    // Two devices started at the same moment, and the other one was first.
    if (!added) throw new OutOfDate({ [place.id]: 1 });
  }
  await used(context, place.id);
  return { version: next };
}

export const myPlace = guarded(
  { name: "see_place", feature, kind: "read", touches: (input: Place) => see(input) },
  async (context, place) => {
    const found = await placeOf(context, place);
    return found ? { state: found.state, version: found.version } : null;
  },
);

export const savePlace = guarded(
  {
    name: "save_place",
    feature,
    kind: "save",
    touches: (input: Place & { state: Record<string, unknown>; version: number }) => see(input),
  },
  (context, { state, version, ...place }) => putPlace(context, place, state, version),
);

/** Keeps a point to come back to. Only the last few are kept. */
export const keepPoint = guarded(
  { name: "keep_point", feature, kind: "save", touches: (input: Place & { name: string }) => see(input) },
  async ({ db, person }, { name, ...place }) => {
    const [found] = await db.select().from(progress).where(whose(person.id, place));
    if (!found) throw new NotFound();
    await db.insert(savedPoints).values({ progressId: found.id, name: name.trim() || "Saved", state: found.state });
    const points = await db
      .select({ id: savedPoints.id })
      .from(savedPoints)
      .where(eq(savedPoints.progressId, found.id))
      .orderBy(desc(savedPoints.at));
    for (const old of points.slice(limits().storySavedPoints)) await db.delete(savedPoints).where(eq(savedPoints.id, old.id));
    return {};
  },
);

export const myPoints = guarded(
  { name: "see_points", feature, kind: "read", touches: (input: Place) => see(input) },
  async ({ db, person }, place) =>
    db
      .select({ id: savedPoints.id, name: savedPoints.name, at: savedPoints.at })
      .from(savedPoints)
      .innerJoin(progress, eq(progress.id, savedPoints.progressId))
      .where(whose(person.id, place))
      .orderBy(desc(savedPoints.at)),
);

/** Goes back to a kept point. Going back is a new step, so where they were isn't lost to others. */
export const goToPoint = guarded(
  { name: "go_to_point", feature, kind: "save", touches: (input: Place & { point: string }) => see(input) },
  async ({ db, person }, { point, ...place }) => {
    const [found] = await db
      .select({ progress, state: savedPoints.state })
      .from(savedPoints)
      .innerJoin(progress, eq(progress.id, savedPoints.progressId))
      .where(and(whose(person.id, place), eq(savedPoints.id, point)));
    if (!found) throw new NotFound();
    const version = found.progress.version + 1;
    await db.update(progress).set({ state: found.state, version, changedAt: new Date() }).where(eq(progress.id, found.progress.id));
    return { version, state: found.state };
  },
);
