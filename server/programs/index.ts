import { and, desc, eq, inArray, lte, notInArray, sql } from "drizzle-orm";
import { limits } from "@/config/limits";
import { namesOf } from "@/server/people";
import { createThing, guarded, hasAccess, sharedWith, type Context } from "@/server/permissions/guard";
import { record } from "@/server/permissions/activity";
import { NotFound, NotValid } from "@/server/permissions/refusals";
import type { Share } from "@/server/permissions/sharing";
import type { ModuleView } from "@/shared/programs";
import { libraryVersion, titleOf, type CheckedProgram } from "./check";
import { pageProgram, readPage, type Placed } from "./page";
import { index, used } from "@/server/search/entries";
import { recentUse } from "@/server/search/recent";
import { placements, programs, programVersions } from "./tables";

const feature = "modules";
const see = async (input: { id: string }) => ({ id: input.id, access: "see" as const });
const change = async (input: { id: string }) => ({ id: input.id, access: "change" as const });

async function viewsOf({ db, person, mayUse }: Context, ids: string[]): Promise<ModuleView[]> {
  if (!ids.length) return [];
  const found = await db
    .select({ id: programs.id, title: programs.title, version: programs.version, source: programVersions.source })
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
  return Promise.all(
    found.map(async (each) => ({
      ...each,
      mayChange: await hasAccess(db, person, each.id, "change"),
      addedBy: adder.get(each.id) ?? null,
    })),
  );
}

async function addVersion({ db, person }: Context, id: string, version: number, source: string) {
  await db.insert(programVersions).values({ programId: id, version, source, library: libraryVersion, madeBy: person.id });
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

export const saveNewModule = guarded(
  { name: "make_module", feature, kind: "save" },
  async (context, input: { program: CheckedProgram; shareWith: Share[] }) => {
    const id = await createThing(context, "module", input.shareWith);
    await context.db.insert(programs).values({ id, kind: "module", title: titleOf(input.program) });
    await addVersion(context, id, 1, input.program);
    await index(context, { id, kind: "module", title: titleOf(input.program) });
    await used(context, id);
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
  await addVersion(context, id, version, source);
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
    const found = await db.select().from(programVersions).where(eq(programVersions.programId, id)).orderBy(desc(programVersions.version));
    const names = await namesOf(db, found.map((each) => each.madeBy));
    return found.map(({ version, madeBy, createdAt, library }) => ({
      version,
      by: names.get(madeBy) ?? "",
      at: createdAt,
      sameLibrary: library === libraryVersion,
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

async function homeOf({ db }: Context, personId: string) {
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

/**
 * Puts a module first on the person's own home. The Owner and OwnerDelegate also put it on the homes
 * of the people they shared it with. Others must ask first, which comes with the approval screens.
 */
export const addToHome = guarded(
  { name: "add_to_home", feature, kind: "save", touches: see },
  async (context, { id }) => {
    const { db, person } = context;
    const runsTheHome = person.role === "owner" || person.role === "owner_delegate";
    const others = runsTheHome ? await sharedWith(context, id) : [];
    const names = await namesOf(db, [person.id, ...others]);
    for (const pageOf of [person.id, ...others]) {
      const [placed] = await db
        .insert(placements)
        .values({ pageOf, moduleId: id, addedBy: person.id })
        .onConflictDoNothing()
        .returning({ module: placements.moduleId });
      if (!placed) continue;
      if (pageOf !== person.id) await record(context, "added_to_home", { kind: "module", thingId: id, personId: pageOf });
      const page = await homeOf(context, pageOf);
      const modules = [{ module: id, size: "wide" as const }, ...(page ? readPage(page.source) : [])];
      const title = homeTitle(names.get(pageOf)!);
      if (page) {
        await addVersion(context, page.id, page.version + 1, pageProgram(title, modules));
        await db.update(programs).set({ version: page.version + 1, changedAt: new Date() }).where(eq(programs.id, page.id));
      } else {
        const pageId = await createThing(context, "page", [], pageOf);
        await db.insert(programs).values({ id: pageId, kind: "page", title, homeOf: pageOf });
        await addVersion(context, pageId, 1, pageProgram(title, modules));
      }
    }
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
    begins: { what: (input: { title: string; subject: string; icon?: string; modules?: string[]; shareWith?: Share[] }) => `make an app called "${input.title}"` },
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
    const open = new Set(modules.map((each) => each.id));
    return { id, title: app.title, subject: app.subject!, icon: app.icon, version: app.version, modules, page: pageProgram(app.title, placed.filter(({ module }) => open.has(module))) };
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
    await saveVersion(context, id, pageProgram(page.title, modules));
    if (page.homeOf === person.id) {
      const keep = modules.map(({ module }) => module);
      await db.delete(placements).where(and(eq(placements.pageOf, person.id), keep.length ? notInArray(placements.moduleId, keep) : undefined));
    }
    return { id };
  },
);
