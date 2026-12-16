import { and, desc, eq, inArray, lte } from "drizzle-orm";
import { limits } from "@/config/limits";
import { namesOf } from "@/server/people";
import { createThing, guarded, hasAccess, sharedWith, type Context } from "@/server/permissions/guard";
import { record } from "@/server/permissions/activity";
import { NotFound } from "@/server/permissions/refusals";
import type { ModuleView } from "@/shared/programs";
import { libraryVersion, titleOf, type CheckedProgram } from "./check";
import { pageProgram, readPage } from "./page";
import { placements, programs, programVersions } from "./tables";

const feature = "modules";
const see = async (input: { id: string }) => ({ id: input.id, access: "see" as const });
const add = async (input: { id: string }) => ({ id: input.id, access: "add" as const });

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
      mayChange: await hasAccess(db, person, each.id, "add"),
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

export const myModules = guarded({ name: "see_modules", feature, kind: "read" }, ({ db, mayUse }) =>
  db
    .select({ id: programs.id, title: programs.title })
    .from(programs)
    .where(and(eq(programs.kind, "module"), mayUse(programs.id, "see")))
    .orderBy(desc(programs.changedAt))
    .limit(limits().itemsPerPage),
);

export const saveNewModule = guarded(
  { name: "make_module", feature, kind: "save" },
  async (context, input: { program: CheckedProgram; shareWith: { person: string; can: "see" | "add" }[] }) => {
    const id = await createThing(context, "module", input.shareWith);
    await context.db.insert(programs).values({ id, kind: "module", title: titleOf(input.program) });
    await addVersion(context, id, 1, input.program);
    const [view] = await viewsOf(context, [id]);
    return view!;
  },
);

export const saveModuleChange = guarded(
  { name: "change_module", feature, kind: "save", touches: add },
  async (context, input: { id: string; program: CheckedProgram }) => {
    const { db, expectVersion } = context;
    const [program] = await db.select().from(programs).where(eq(programs.id, input.id)).for("update");
    if (!program) throw new NotFound();
    expectVersion(input.id, program.version);
    const version = program.version + 1;
    await addVersion(context, input.id, version, input.program);
    await db
      .update(programs)
      .set({ version, title: titleOf(input.program), changedAt: new Date() })
      .where(eq(programs.id, input.id));
    const [view] = await viewsOf(context, [input.id]);
    return view!;
  },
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
    const others = runsTheHome ? (await sharedWith(context, id)).map((share) => share.person) : [];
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
