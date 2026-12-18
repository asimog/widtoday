import { and, asc, desc, eq, gt, ilike, inArray, like, lt, lte, ne, not, notInArray, or, sql } from "drizzle-orm";
import { limits } from "@/config/limits";
import { namesOf } from "@/server/people";
import { createThing, guarded, hasAccess, sharedWith, type Context } from "@/server/permissions/guard";
import { record } from "@/server/permissions/activity";
import { NotFound, NotValid } from "@/server/permissions/refusals";
import { followSharing, reachOf, setSharing, type Share } from "@/server/permissions/sharing";
import type { ModuleView } from "@/shared/programs";
import type { LibraryId } from "@/shared/experiences";
import { blockedIn, safetyFor } from "@/server/safety";
import { rendersToday, titleOf, wordsIn, type CheckedProgram } from "./check";
import { versionOf } from "./libraries";
import { pageProgram, readPage, type Placed } from "./page";
import { index, searchEntries, titlesOf, used } from "@/server/search/entries";
import { recentUse } from "@/server/search/recent";
import { storyPages } from "@/server/records/stories/pages";
import { placements, programs, programVersions, screenProblems } from "./tables";

const feature = "modules";
const see = async (input: { id: string }) => ({ id: input.id, access: "see" as const });
const change = async (input: { id: string }) => ({ id: input.id, access: "change" as const });

export async function viewsOf({ db, person, mayUse }: Context, ids: string[]): Promise<ModuleView[]> {
  if (!ids.length) return [];
  const found = await db
    .select({ id: programs.id, title: programs.title, version: programs.version, library: programs.uses, source: programVersions.source })
    .from(programs)
    .innerJoin(
      programVersions,
      and(eq(programVersions.programId, programs.id), eq(programVersions.version, programs.version)),
    )
    .where(and(inArray(programs.id, ids), eq(programs.kind, "module"), mayUse(programs.id, "see")));
  const from = await db
    .select({ module: placements.moduleId, by: placements.addedBy })
    .from(placements)
    .where(and(eq(placements.pageOf, person.id), inArray(placements.moduleId, ids)));
  const added = from.filter((each) => each.by !== person.id);
  const names = await namesOf(db, added.map((each) => each.by));
  const adder = new Map(added.map((each) => [each.module, names.get(each.by)]));
  // What is kept away from a child stays away, even if it was made for someone else first.
  const safety = await safetyFor(db, person);
  const fine = found.filter((each) => !blockedIn(wordsIn(each.source).join(" "), safety).length);
  return Promise.all(
    fine.map(async (each) => ({
      ...each,
      mayChange: await hasAccess(db, person, each.id, "change"),
      mine: await hasAccess(db, person, each.id, "own"),
      addedBy: adder.get(each.id) ?? null,
    })),
  );
}

export async function addVersion({ db, person }: Context, id: string, version: number, source: string, library: LibraryId = "module") {
  await db.insert(programVersions).values({ programId: id, version, source, library: versionOf(library), madeBy: person.id });
  // Keep the last few of each thing.
  await db
    .delete(programVersions)
    .where(and(eq(programVersions.programId, id), lte(programVersions.version, version - limits().versionsToKeep)));
}

export const openModule = guarded(
  { name: "open_module", feature, kind: "read", touches: see },
  async (context, { id }) => {
    const [view] = await viewsOf(context, [id]);
    if (!view) throw new NotFound();
    return view;
  },
);

/** Modules this person may open, the one used last first, so "this" and "it" can be worked out. */
export const myModules = guarded({ name: "see_modules", feature, kind: "read" }, ({ db, person, mayUse }) =>
  db
    .select({ id: programs.id, title: programs.title })
    .from(programs)
    .leftJoin(recentUse, and(eq(recentUse.thingId, programs.id), eq(recentUse.personId, person.id)))
    .where(and(eq(programs.kind, "module"), mayUse(programs.id, "see")))
    .orderBy(desc(sql`greatest(${programs.changedAt}, coalesce(${recentUse.at}, ${programs.changedAt}))`))
    .limit(limits().itemsPerPage),
);

/** Discoveries and creations this person may open, newest first, for Explore. */
export const recentMade = guarded({ name: "see_made", feature, kind: "read" }, ({ db, mayUse }) =>
  db
    .select({ id: programs.id, title: programs.title, library: programs.uses })
    .from(programs)
    .where(and(eq(programs.kind, "module"), ne(programs.uses, "module"), mayUse(programs.id, "see")))
    .orderBy(desc(programs.changedAt))
    .limit(limits().itemsPerPage),
);

/** The same, and apps too, for a shelf on a screen. */
export const myThings = guarded({ name: "see_my_things", feature: "household", kind: "read" }, async ({ db, mayUse }, { kind }: { kind?: string }) => {
  const found = await db
    .select({ id: programs.id, title: programs.title, kind: programs.kind, uses: programs.uses })
    .from(programs)
    .where(and(mayUse(programs.id, "see"), ne(programs.kind, "page"), or(eq(programs.kind, "app"), ne(programs.uses, "module"))))
    .orderBy(desc(programs.changedAt))
    .limit(limits().itemsPerPage);
  return found.map((each) => ({ id: each.id, title: each.title, kind: each.kind === "app" ? "app" : each.uses })).filter((each) => !kind || each.kind === kind);
});

/**
 * Everything someone made or was given, for the list of things made. Stories live in their own table,
 * so this asks the search index, which holds a title for each thing. Nothing here opens for anyone who
 * couldn't open it already.
 */
export const madeHere = guarded(
  { name: "see_made_here", feature: "household", kind: "read" },
  async ({ db, person, mayUse }, { name, type, mine, oldest, cursor }: { name?: string; type?: string[]; mine?: boolean; oldest?: boolean; cursor?: string }) => {
    const order = oldest ? asc : desc;
    const most = limits().itemsPerPage;
    const kind = sql<string>`case when ${searchEntries.kind} = 'module' then (case when ${programs.uses} = 'module' then 'screen' else ${programs.uses} end) else ${searchEntries.kind} end`;
    const found = await db
      .select({ id: searchEntries.thingId, title: searchEntries.title, type: kind, updatedAt: searchEntries.changedAt, isOwner: sql<boolean>`${mayUse(searchEntries.thingId, "own")}`, isEditable: sql<boolean>`${mayUse(searchEntries.thingId, "change")}`, version: programs.version })
      .from(searchEntries)
      .leftJoin(programs, eq(programs.id, searchEntries.thingId))
      .where(
        and(
          inArray(searchEntries.kind, ["module", "app", "story"]),
          mayUse(searchEntries.thingId, "see"),
          mine === undefined ? undefined : mine ? mayUse(searchEntries.thingId, "own") : not(mayUse(searchEntries.thingId, "own")),
          name?.trim() ? ilike(searchEntries.title, `%${name.trim().replace(/[%_\\]/g, "\\$&")}%`) : undefined,
          type?.length ? inArray(kind, type) : undefined,
          cursor ? (oldest ? gt : lt)(searchEntries.changedAt, new Date(cursor)) : undefined,
        ),
      )
      .orderBy(order(searchEntries.changedAt))
      .limit(most + 1);
    const shown = found.slice(0, most);
    const safety = await safetyFor(db, person);
    return {
      artifacts: shown.filter((each) => !blockedIn(each.title, safety).length).map(({ updatedAt, version, ...each }) => ({ ...each, updatedAt: updatedAt.toISOString(), version: String(version ?? 1) })),
      nextCursor: found.length > most ? shown.at(-1)!.updatedAt.toISOString() : undefined,
    };
  },
);

export const saveNewModule = guarded(
  { name: "make_module", feature, kind: "save" },
  async (context, input: { program: CheckedProgram; library?: LibraryId; shareWith: Share[] }) => {
    const id = await createThing(context, "module", input.shareWith);
    await context.db.insert(programs).values({ id, kind: "module", title: titleOf(input.program), uses: input.library ?? "module" });
    await addVersion(context, id, 1, input.program, input.library);
    await index(context, { id, kind: "module", title: titleOf(input.program) });
    await used(context, id);
    // Made for others as well, so what it shows, such as a photo, has to open for them too.
    if (input.shareWith.length) await followSharing(context, await shownBy(context, id), { people: [], everyone: null }, await reachOf(context, id));
    const [view] = await viewsOf(context, [id]);
    return view!;
  },
);

async function saveVersion(context: Context, id: string, source: string) {
  const { db, expectVersion } = context;
  const [program] = await db.select().from(programs).where(eq(programs.id, id)).for("update");
  if (!program) throw new NotFound();
  expectVersion(id, program.version);
  const version = program.version + 1;
  const title = program.kind === "module" ? titleOf(source) : program.title;
  await addVersion(context, id, version, source, program.uses);
  await db.update(programs).set({ version, title, changedAt: new Date() }).where(eq(programs.id, id));
  await index(context, { id, kind: program.kind, title, words: [program.subject] });
  await used(context, id);
}

export const saveModuleChange = guarded(
  { name: "change_module", feature, kind: "save", touches: change },
  async (context, input: { id: string; program: CheckedProgram }) => {
    await saveVersion(context, input.id, input.program);
    const [view] = await viewsOf(context, [input.id]);
    return view!;
  },
);

/** The versions that are kept, newest first. Whether a newer library can still show one is said too. */
export const versionsOf = guarded(
  { name: "see_versions", feature, kind: "read", touches: change },
  async ({ db }, { id }) => {
    const [program] = await db.select({ uses: programs.uses }).from(programs).where(eq(programs.id, id));
    const found = await db.select().from(programVersions).where(eq(programVersions.programId, id)).orderBy(desc(programVersions.version));
    const names = await namesOf(db, found.map((each) => each.madeBy));
    return found.map(({ version, madeBy, createdAt, library }) => ({
      version,
      by: names.get(madeBy) ?? "",
      at: createdAt,
      sameLibrary: library === versionOf(program!.uses),
    }));
  },
);

/** Goes back to an older version by making it the newest, so nothing is lost. */
export const restoreVersion = guarded(
  { name: "restore_version", feature, kind: "save", touches: (input: { id: string; version: number }) => change(input) },
  async (context, { id, version }) => {
    const [old] = await context.db
      .select({ source: programVersions.source })
      .from(programVersions)
      .where(and(eq(programVersions.programId, id), eq(programVersions.version, version)));
    if (!old) throw new NotFound();
    // It becomes the newest only if today's components can still show it.
    // A page or an app is arranged by the app itself, in the page library; only a module is checked here.
    const [program] = await context.db.select({ uses: programs.uses, kind: programs.kind }).from(programs).where(eq(programs.id, id));
    const problems = program?.kind === "module" ? rendersToday(old.source, program.uses as LibraryId) : [];
    if (problems.length) throw new NotValid("That version can't be shown any more, so the newest one was kept.");
    await saveVersion(context, id, old.source);
    const [view] = await viewsOf(context, [id]);
    return view ?? null;
  },
);

/** Modules this person made that aren't on their home, such as one left before it was added. */
export const looseModules = guarded({ name: "see_loose_modules", feature, kind: "read" }, async ({ db, person, mayUse }) =>
  db
    .select({ id: programs.id, title: programs.title })
    .from(programs)
    .leftJoin(placements, and(eq(placements.moduleId, programs.id), eq(placements.pageOf, person.id)))
    .where(and(eq(programs.kind, "module"), mayUse(programs.id, "own"), sql`${placements.moduleId} is null`))
    .orderBy(desc(programs.changedAt))
    .limit(limits().itemsPerPage),
);

export async function homeOf({ db }: Context, personId: string) {
  const [page] = await db
    .select({ id: programs.id, version: programs.version, source: programVersions.source })
    .from(programs)
    .innerJoin(
      programVersions,
      and(eq(programVersions.programId, programs.id), eq(programVersions.version, programs.version)),
    )
    .where(eq(programs.homeOf, personId));
  return page;
}

const homeTitle = (name: string) => `${name}'s home`;

/** A person's home: the page that arranges it, and the modules on it they may still open. */
export const myHome = guarded({ name: "open_home", feature, kind: "read" }, async (context) => {
  const page = await homeOf(context, context.person.id);
  const placed = page ? readPage(page.source) : [];
  const modules = await viewsOf(context, placed.map(({ module }) => module));
  const open = new Set(modules.map(({ id }) => id));
  return {
    id: page?.id ?? null,
    version: page?.version ?? 0,
    page: pageProgram(homeTitle(context.person.name), placed.filter(({ module }) => open.has(module))),
    modules,
  };
});

/** Puts a module first on someone's page. Nothing happens if it is already there. */
export async function placeOn(context: Context, id: string, pageOf: string, addedBy = context.person.id) {
  const { db, person } = context;
  const [placed] = await db.insert(placements).values({ pageOf, moduleId: id, addedBy }).onConflictDoNothing().returning({ module: placements.moduleId });
  if (!placed) return;
  if (pageOf !== person.id) await record(context, "added_to_home", { kind: "module", thingId: id, personId: pageOf });
  const page = await homeOf(context, pageOf);
  const modules = [{ module: id, size: "wide" as const }, ...(page ? readPage(page.source) : [])];
  const title = homeTitle((await namesOf(db, [pageOf])).get(pageOf)!);
  if (page) {
    await addVersion(context, page.id, page.version + 1, pageProgram(title, modules));
    await db.update(programs).set({ version: page.version + 1, changedAt: new Date() }).where(eq(programs.id, page.id));
  } else {
    const pageId = await createThing(context, "page", [], pageOf);
    await db.insert(programs).values({ id: pageId, kind: "page", title, homeOf: pageOf });
    await addVersion(context, pageId, 1, pageProgram(title, modules));
  }
}

/**
 * Puts a module first on the person's own home. The Owner and OwnerDelegate also put it on the homes
 * of the people they shared it with. Everyone else offers it, in `offers.ts`.
 */
export const addToHome = guarded(
  { name: "add_to_home", feature, kind: "save", touches: see },
  async (context, { id }) => {
    const { person } = context;
    const runsTheHome = person.role === "owner" || person.role === "owner_delegate";
    const others = runsTheHome ? await sharedWith(context, id) : [];
    for (const pageOf of [person.id, ...others]) await placeOn(context, id, pageOf);
    return { id };
  },
);

/**
 * An app is a whole page about one subject, with its own icon. It arranges modules the same way a
 * home does, so a module can grow into an app and an app's module can go on a home.
 */
export const makeApp = guarded(
  {
    name: "make_app",
    feature,
    kind: "save",
    begins: {
      // Asking for it already needed a yes, if one was needed.
      when: (input: { title: string; subject: string; icon?: string; modules?: string[]; shareWith?: Share[]; fromRequest?: boolean }) => !input.fromRequest,
      what: (input) => `make an app called "${input.title}"`,
    },
  },
  async (context, { title, subject, icon, modules = [], shareWith }) => {
    const name = title.trim();
    if (!name || !subject.trim()) throw new NotValid("Give the app a name and say what it is about.");
    for (const each of modules) if (!(await hasAccess(context.db, context.person, each, "see"))) throw new NotFound();
    const id = await createThing(context, "app", shareWith);
    await context.db.insert(programs).values({ id, kind: "app", title: name, subject: subject.trim(), icon });
    await addVersion(context, id, 1, pageProgram(name, modules.map((each) => ({ module: each, size: "wide" }))));
    await index(context, { id, kind: "app", title: name, words: [subject] });
    return { id, title: name };
  },
);

/** The apps this person may open, for the icons on their home. */
export const myApps = guarded({ name: "see_apps", feature, kind: "read" }, ({ db, mayUse }) =>
  db
    .select({ id: programs.id, title: programs.title, icon: programs.icon })
    .from(programs)
    .where(and(eq(programs.kind, "app"), mayUse(programs.id, "see")))
    .orderBy(desc(programs.changedAt))
    .limit(limits().itemsPerPage),
);

/** Puts something just made first in an app. It can be a module or a story. */
export const addToApp = guarded(
  { name: "add_to_app", feature, kind: "save", touches: (input: { app: string; thing: string }) => change({ id: input.app }) },
  async (context, { app, thing }) => {
    const { db, person } = context;
    if (!(await hasAccess(db, person, thing, "see"))) throw new NotFound();
    // It adds to whatever is there now, so two people adding at once both succeed.
    await db.select({ id: programs.id }).from(programs).where(eq(programs.id, app)).for("update");
    const [found] = await db
      .select({ title: programs.title, source: programVersions.source })
      .from(programs)
      .innerJoin(programVersions, and(eq(programVersions.programId, programs.id), eq(programVersions.version, programs.version)))
      .where(and(eq(programs.id, app), eq(programs.kind, "app")));
    if (!found) throw new NotFound();
    const placed = readPage(found.source);
    if (!placed.some((each) => each.module === thing)) {
      await saveVersion({ ...context, expectVersion: () => {} }, app, pageProgram(found.title, [{ module: thing, size: "wide" }, ...placed]));
      // Whoever has the app can open what is put in it.
      const reach = await reachOf(context, app);
      await followSharing(context, [...(await shownBy(context, app)).filter((each) => each.id === thing), ...(await shownBy(context, thing))], { people: [], everyone: null }, reach);
    }
    return { id: app };
  },
);

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g;

/** Where something can be seen: the modules this person may open that show it. */
export const screensShowing = guarded({ name: "see_screens", feature, kind: "read", touches: see }, ({ db, mayUse }, { id }) =>
  db
    .select({ id: programs.id, title: programs.title })
    .from(programs)
    .innerJoin(programVersions, and(eq(programVersions.programId, programs.id), eq(programVersions.version, programs.version)))
    .where(and(eq(programs.kind, "module"), mayUse(programs.id, "see"), like(programVersions.source, `%${id}%`)))
    .orderBy(desc(programs.changedAt))
    .limit(5),
);

/** The things a module or an app puts on the screen, and what else of this person's shows each one. */
async function shownBy({ db, mayUse }: Context, id: string, seen = new Set([id])): Promise<{ id: string; alsoShownBy: string[] }[]> {
  const [program] = await db
    .select({ source: programVersions.source, kind: programs.kind })
    .from(programs)
    .innerJoin(programVersions, and(eq(programVersions.programId, programs.id), eq(programVersions.version, programs.version)))
    .where(eq(programs.id, id));
  // A story's pages can hold the family's photos and recordings too.
  const now: { kind: string; source: string } = program ?? { kind: "story", source: await storyPages(db, id) };
  const inside: { id: string; alsoShownBy: string[] }[] = [];
  for (const each of new Set(now.source.match(UUID) ?? [])) {
    if (seen.has(each)) continue;
    seen.add(each);
    const also = await db
      .select({ id: programs.id })
      .from(programs)
      .innerJoin(programVersions, and(eq(programVersions.programId, programs.id), eq(programVersions.version, programs.version)))
      .where(and(ne(programs.id, id), ne(programs.kind, "page"), mayUse(programs.id, "own"), like(programVersions.source, `%${each}%`)));
    inside.push({ id: each, alsoShownBy: also.map((one) => one.id) });
    if (now.kind === "app") inside.push(...(await shownBy({ db, mayUse } as Context, each, seen)));
  }
  return inside;
}

/** Says who something is shared with, and keeps the lists and records it shows in step. */
export const shareThing = guarded(setSharing.action, async (context, input: Parameters<typeof setSharing>[1]) => {
  const before = await reachOf(context, input.id);
  const done = await setSharing.inside(context, input);
  await followSharing(context, await shownBy(context, input.id), before, await reachOf(context, input.id));
  return done;
});

/** Opens an app. Anyone it is shared with sees only the modules in it they may open. */
export const openApp = guarded(
  { name: "open_app", feature, kind: "read", touches: see },
  async (context, { id }) => {
    const [app] = await context.db
      .select({ title: programs.title, subject: programs.subject, icon: programs.icon, version: programs.version, source: programVersions.source })
      .from(programs)
      .innerJoin(programVersions, and(eq(programVersions.programId, programs.id), eq(programVersions.version, programs.version)))
      .where(and(eq(programs.id, id), eq(programs.kind, "app")));
    if (!app) throw new NotFound();
    const placed = readPage(app.source);
    const modules = await viewsOf(context, placed.map(({ module }) => module));
    const titles = await titlesOf(context, placed.map(({ module }) => module));
    const stories = [...titles.values()].filter((each) => each.kind === "story").map(({ id, title }) => ({ id, title }));
    const open = new Set([...modules, ...stories].map((each) => each.id));
    return { id, title: app.title, subject: app.subject!, icon: app.icon, version: app.version, modules, stories, mine: await hasAccess(context.db, context.person, id, "own"), mayChange: await hasAccess(context.db, context.person, id, "change"), page: pageProgram(app.title, placed.filter(({ module }) => open.has(module))) };
  },
);

/** Sets which modules are in an app or on the person's own home, and in what order. */
export const arrange = guarded(
  { name: "arrange", feature: "household", kind: "save", touches: (input: { id: string; modules: Placed[] }) => change(input) },
  async (context, { id, modules }) => {
    const { db, person } = context;
    const [page] = await db.select().from(programs).where(eq(programs.id, id));
    if (!page || page.kind === "module") throw new NotFound();
    for (const { module } of modules) if (!(await hasAccess(db, person, module, "see"))) throw new NotFound();
    // A child can move a module a parent added, but can't take it away.
    if (page.homeOf === person.id && person.role === "child") {
      const added = await db.select().from(placements).where(eq(placements.pageOf, person.id));
      const missing = added.find((each) => each.addedBy !== person.id && !modules.some(({ module }) => module === each.moduleId));
      if (missing) throw new NotValid("A grown-up added that, so it stays. You can move it.");
    }
    // In a shared app, what this person can't see stays where it was instead of vanishing for the others.
    const [now] = await db.select({ source: programVersions.source }).from(programVersions).where(and(eq(programVersions.programId, id), eq(programVersions.version, page.version)));
    const unseen: Placed[] = [];
    for (const placed of page.kind === "app" ? readPage(now!.source) : []) if (!(await hasAccess(db, person, placed.module, "see"))) unseen.push(placed);
    await saveVersion(context, id, pageProgram(page.title, [...modules, ...unseen]));
    if (page.homeOf === person.id) {
      const keep = modules.map(({ module }) => module);
      // Something put back, such as by undoing, is placed again.
      if (keep.length) await db.insert(placements).values(keep.map((moduleId) => ({ pageOf: person.id, moduleId, addedBy: person.id }))).onConflictDoNothing();
      await db.delete(placements).where(and(eq(placements.pageOf, person.id), keep.length ? notInArray(placements.moduleId, keep) : undefined));
    }
    return { id };
  },
);

/** Counts the renderer's problems for one saved version, by code. Only someone who may see it can report. */
export const noteScreenProblems = guarded(
  { name: "note_screen_problems", feature, kind: "save", touches: async (input: { id: string; version: number; codes: string[] }) => ({ id: input.id, access: "see" as const }) },
  async ({ db }, { id, version, codes }) => {
    for (const code of [...new Set(codes)].slice(0, limits().screenProblemCodes)) {
      await db
        .insert(screenProblems)
        .values({ programId: id, version, code })
        .onConflictDoUpdate({ target: [screenProblems.programId, screenProblems.version, screenProblems.code], set: { count: sql`${screenProblems.count} + 1`, lastAt: new Date() } });
    }
    return { id };
  },
);

/** Every problem the renderer reported for one saved program, newest version first. */
export const problemsOf = guarded(
  { name: "see_screen_problems", feature, kind: "read", touches: change },
  async ({ db }, { id }: { id: string }) =>
    db.select({ version: screenProblems.version, code: screenProblems.code, count: screenProblems.count }).from(screenProblems).where(eq(screenProblems.programId, id)).orderBy(desc(screenProblems.version)),
);
