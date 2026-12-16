import type { Database } from "@/server/platform/database";
import { recentUse, searchEntries } from "./tables";

/** Lets something be found. Other parts call this when they save, inside the same transaction. */
export async function index(
  { db }: { db: Database },
  { id, kind, title, words }: { id: string; kind: string; title: string; words?: (string | null | undefined)[] },
) {
  const values = { kind, title, words: (words ?? []).filter(Boolean).join(" \n "), changedAt: new Date() };
  await db.insert(searchEntries).values({ thingId: id, ...values }).onConflictDoUpdate({ target: searchEntries.thingId, set: values });
}

/** Notes that someone used something just now. */
export async function used({ db, person }: { db: Database; person: { id: string } }, thingId: string) {
  const at = new Date();
  await db
    .insert(recentUse)
    .values({ personId: person.id, thingId, at })
    .onConflictDoUpdate({ target: [recentUse.personId, recentUse.thingId], set: { at } });
}
