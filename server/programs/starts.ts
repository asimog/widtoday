import { and, eq, inArray, isNotNull, sql } from "drizzle-orm";
import { limits } from "@/config/limits";
import { guarded, sharedWith, type Context } from "@/server/permissions/guard";
import { NotFound, NotValid } from "@/server/permissions/refusals";
import { putAway } from "@/server/permissions/sharing";
import { things } from "@/server/permissions/things";
import { recentUse } from "@/server/search/recent";
import { addVersion, homeOf, viewsOf } from "./index";
import { pageProgram, readPage, type Placed } from "./page";
import { placements, programs, starts } from "./tables";

/** The pages someone began with, going back to them, and tidying what is no longer used. */
const feature = "household";
const mine = (personId: string, page: string) => and(eq(starts.personId, personId), eq(starts.page, page));

/**
 * Says a page is being set up for this person. True only for whoever came first, so two open tabs
 * don't both do it. One that was cut off, and so has no modules, can be started again later.
 */
export const claimStart = guarded({ name: "claim_start", feature, kind: "save" }, async ({ db, person }, { page }: { page: string }) => {
  const cutOff = sql`now() - make_interval(secs => ${limits().aiRequestSeconds})`;
  const [claimed] = await db
    .insert(starts)
    .values({ personId: person.id, page })
    .onConflictDoUpdate({ target: [starts.personId, starts.page], set: { at: new Date() }, setWhere: sql`${starts.modules} = '[]'::jsonb and ${starts.at} < ${cutOff}` })
    .returning({ id: starts.id });
  return { first: Boolean(claimed) };
});

export const keepStart = guarded({ name: "keep_start", feature, kind: "save" }, async ({ db, person }, { page, modules }: { page: string; modules: string[] }) => {
  await db.insert(starts).values({ personId: person.id, page, modules }).onConflictDoUpdate({ target: [starts.personId, starts.page], set: { modules, at: new Date() } });
  return {};
});

/** Whether this home has been set up. While it is being built it isn't yet, so the progress stays on the screen. */
export const homeIsReady = guarded({ name: "see_home_ready", feature, kind: "read" }, async ({ db, person }) => {
  const [found] = await db.select({ modules: starts.modules }).from(starts).where(mine(person.id, "home"));
  return Boolean(found?.modules.length);
});

/** The modules a page began with that this person can still open, or null if it was never set up. */
export const startOf = guarded({ name: "see_start", feature, kind: "read" }, async (context, { page }: { page: string }) => {
  const [found] = await context.db.select().from(starts).where(mine(context.person.id, page));
  return found ? await viewsOf(context, found.modules) : null;
});

/** Forgets that a page was changed, so the ready one shows again. What was made stays with its owner. */
export const dropStart = guarded({ name: "drop_start", feature, kind: "save" }, async ({ db, person }, { page }: { page: string }) => {
  if (page === "home") throw new NotFound();
  await db.delete(starts).where(mine(person.id, page));
  return {};
});

async function setHome(context: Context, modules: Placed[]) {
  const { db, person } = context;
  const page = await homeOf(context, person.id);
  if (!page) throw new NotFound();
  await addVersion(context, page.id, page.version + 1, pageProgram(`${person.name}'s home`, modules));
  await db.update(programs).set({ version: page.version + 1, changedAt: new Date() }).where(eq(programs.id, page.id));
  return { before: readPage(page.source) };
}

/** Back to the starting setup. Nothing is deleted: what comes off the page is still there to open. */
export const resetHome = guarded({ name: "reset_home", feature, kind: "save" }, async (context) => {
  const { db, person } = context;
  const [start] = await db.select().from(starts).where(mine(person.id, "home"));
  if (!start?.modules.length) throw new NotValid("This home has nothing to go back to yet.");
  // One of them may have been put away since.
  await db.update(things).set({ deletedAt: null }).where(and(inArray(things.id, start.modules), eq(things.ownerId, person.id), isNotNull(things.deletedAt)));
  const open = new Set((await viewsOf(context, start.modules)).map((each) => each.id));
  const back = start.modules.filter((each) => open.has(each));
  if (!back.length) throw new NotValid("This home has nothing to go back to yet.");
  // What a grown-up put on a child's page stays there.
  const given = person.role === "child" ? (await db.select().from(placements).where(eq(placements.pageOf, person.id))).filter((each) => each.addedBy !== person.id && !back.includes(each.moduleId)).map((each) => each.moduleId) : [];
  const keep = [...back, ...given];
  const { before } = await setHome(context, keep.map((module) => ({ module, size: "wide" })));
  await db.insert(placements).values(back.map((moduleId) => ({ pageOf: person.id, moduleId, addedBy: person.id }))).onConflictDoNothing();
  return { before: before.filter((each) => each.module) };
});

export const homeVersion = guarded({ name: "see_home_version", feature, kind: "read" }, async (context) => ({ version: (await homeOf(context, context.person.id))?.version ?? 0 }));

/** One module on this person's home that nobody has used for a long while. It is only ever offered. */
export const toTidy = guarded({ name: "see_unused", feature, kind: "read" }, async (context) => {
  const { db, person } = context;
  const [oldest] = await db
    .select({ id: placements.moduleId, title: programs.title })
    .from(placements)
    .innerJoin(programs, eq(programs.id, placements.moduleId))
    .leftJoin(recentUse, and(eq(recentUse.thingId, placements.moduleId), eq(recentUse.personId, person.id)))
    .where(
      and(
        eq(placements.pageOf, person.id),
        // A child can't take away what a grown-up put there, so it isn't offered.
        person.role === "child" ? eq(placements.addedBy, person.id) : undefined,
        sql`greatest(${placements.createdAt}, coalesce(${recentUse.at}, ${placements.createdAt})) < now() - make_interval(days => ${limits().tidyAfterDays})`,
        context.mayUse(placements.moduleId, "see"),
      ),
    )
    .orderBy(sql`coalesce(${recentUse.at}, ${placements.createdAt})`)
    .limit(1);
  return oldest ?? null;
});

/** Takes a module off the home. If it is this person's and nobody else has it, it is put away too. */
export const tidyAway = guarded(
  { name: "tidy_away", feature, kind: "save", touches: async (input: { id: string }) => ({ id: input.id, access: "see" }) },
  async (context, { id }) => {
    const { db, person } = context;
    const [placed] = await db.select().from(placements).where(and(eq(placements.pageOf, person.id), eq(placements.moduleId, id)));
    const page = await homeOf(context, person.id);
    if (!placed || !page) throw new NotFound();
    if (person.role === "child" && placed.addedBy !== person.id) throw new NotValid("A grown-up added that, so it stays. You can move it.");
    await setHome(context, readPage(page.source).filter((each) => each.module !== id));
    await db.delete(placements).where(and(eq(placements.pageOf, person.id), eq(placements.moduleId, id)));
    const [thing] = await db.select({ owner: things.ownerId }).from(things).where(eq(things.id, id));
    const onlyTheirs = thing!.owner === person.id && !(await sharedWith(context, id)).length;
    if (onlyTheirs) await putAway.inside(context, { id });
    return { id, away: onlyTheirs };
  },
);
