import { z } from "zod/v4";
import { checksFor, gather } from "@/agent/context";
import { readyPages } from "@/agent/ready";
import { householdPeople, personOf, type Session } from "@/server/people";
import { NotFound, NotValid, SignedOut } from "@/server/permissions/refusals";
import { database } from "@/server/platform/database";
import { saveNewModule } from "@/server/programs";
import { checkModule } from "@/server/programs/check";
import { dropStart, keepStart, startOf } from "@/server/programs/starts";
import type { ModuleView } from "@/shared/programs";

/**
 * The pages that are there from the start: what two people share ("with:" and a person's id), the
 * family's history and its storybook. Each opens as it was written until someone changes theirs.
 */
async function readySource(session: Session, page: string): Promise<{ source: string; title: string }> {
  if (page === "history") return { source: readyPages.history(), title: "Our family" };
  if (page === "knows") return { source: readyPages.knows(), title: "What our home knows" };
  if (page === "storybook") return { source: readyPages.storybook(), title: "The Family Storybook" };
  const other = page.startsWith("with:") ? page.slice(5) : "";
  if (!z.uuid().safeParse(other).success) throw new NotFound();
  const db = await database();
  const person = await personOf(db, session);
  if (!person) throw new SignedOut();
  const found = (await householdPeople(db, person.household.id)).find((each) => each.id === other);
  if (!found || found.id === person.id) throw new NotFound();
  return { source: readyPages.between(found.name, found.id), title: `You and ${found.name}` };
}

export type ReadyPage = { page: string; title: string; source: string; module: ModuleView | null };

export async function readyPage(session: Session, page: string): Promise<ReadyPage> {
  const ready = await readySource(session, page);
  const [module = null] = (await startOf(session, { page })) ?? [];
  return { page, title: ready.title, source: module?.source ?? ready.source, module };
}

/** Keeps this person's own copy of a ready page, so the AI can change it. */
export async function keepReady(session: Session, { page }: { page: string }): Promise<ModuleView> {
  const ready = await readyPage(session, page);
  if (ready.module) return ready.module;
  const { screenTools } = await gather(session);
  const { program } = await checkModule(ready.source, await checksFor(session, screenTools));
  if (!program) throw new NotValid("This page needs something that is turned off for you, so it can't be changed yet.");
  const own = await saveNewModule(session, { program, shareWith: [] });
  await keepStart(session, { page, modules: [own.id] });
  return own;
}

export const dropReady = (session: Session, { page }: { page: string }) => dropStart(session, { page });
