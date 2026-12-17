import { and, inArray } from "drizzle-orm";
import type { Database } from "@/server/platform/database";
import type { Context } from "@/server/permissions/guard";
import { things } from "@/server/permissions/things";
import { recentUse, searchEntries } from "./tables";

/** Lets something be found. Other parts call this when they save, inside the same transaction. */
export async function index(
  { db }: { db: Database },
  { id, kind, title, words }: { id: string; kind: string; title: string; words?: (string | null | undefined)[] },
) {
  const values = { kind, title, words: (words ?? []).filter(Boolean).join(" \n "), changedAt: new Date() };
  await db.insert(searchEntries).values({ thingId: id, ...values }).onConflictDoUpdate({ target: searchEntries.thingId, set: values });
}

/** What some things are called, for showing in a message or a post. Leaves out any this person may not see. */
export async function titlesOf({ db, mayUse }: Pick<Context, "db" | "mayUse">, ids: string[]) {
  if (!ids.length) return new Map<string, { id: string; kind: string; title: string }>();
  const allowed = await db.select({ id: things.id, kind: things.kind }).from(things).where(and(inArray(things.id, ids), mayUse(things.id, "see")));
  const named = await db.select({ id: searchEntries.thingId, title: searchEntries.title }).from(searchEntries).where(inArray(searchEntries.thingId, ids));
  return new Map(allowed.map((each) => [each.id, { ...each, title: named.find((one) => one.id === each.id)?.title ?? "" }]));
}

/** Notes that someone used something just now. */
export async function used({ db, person }: { db: Database; person: { id: string } }, thingId: string) {
  const at = new Date();
  await db
    .insert(recentUse)
    .values({ personId: person.id, thingId, at })
    .onConflictDoUpdate({ target: [recentUse.personId, recentUse.thingId], set: { at } });
}

/** For listing what someone made, by title. Holds no contents beyond what search already does. */
export { searchEntries } from "./tables";
