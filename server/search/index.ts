import { and, desc, eq, getTableColumns, inArray, sql } from "drizzle-orm";
import { limits } from "@/config/limits";
import { guarded } from "@/server/permissions/guard";
import { things } from "@/server/permissions/things";
import { used } from "./entries";
import { recentUse, searchEntries } from "./tables";

const feature = "household";

/**
 * Finds things by their words, best first. Permission is applied before anything is ranked, so a
 * result, or the number of results, never hints at something hidden.
 */
export const find = guarded(
  { name: "find", feature, kind: "read" },
  ({ db, person, mayUse }, { words, kinds }: { words: string; kinds?: string[] }) => {
    const query = sql`websearch_to_tsquery('english', ${words})`;
    const { thingId: id, kind, title, changedAt } = getTableColumns(searchEntries);
    // Something used lately comes before something just as good that wasn't.
    const rank = sql<number>`ts_rank(${searchEntries.found}, ${query}) + case when ${recentUse.at} > now() - interval '7 days' then 0.2 else 0 end`;
    return db
      .select({ id, kind, title, changedAt })
      .from(searchEntries)
      .leftJoin(recentUse, and(eq(recentUse.thingId, searchEntries.thingId), eq(recentUse.personId, person.id)))
      .where(
        and(
          mayUse(searchEntries.thingId, "see"),
          sql`${searchEntries.found} @@ ${query}`,
          kinds?.length ? inArray(searchEntries.kind, kinds) : undefined,
        ),
      )
      .orderBy(desc(rank), desc(searchEntries.changedAt))
      .limit(limits().itemsPerPage);
  },
);

/** What this person used lately and may still use. */
export const recent = guarded(
  { name: "see_recent", feature, kind: "read" },
  ({ db, person, mayUse }, { kinds }: { kinds?: string[] }) =>
    db
      .select({ id: searchEntries.thingId, kind: searchEntries.kind, title: searchEntries.title, at: recentUse.at })
      .from(recentUse)
      .innerJoin(searchEntries, eq(searchEntries.thingId, recentUse.thingId))
      .where(
        and(
          eq(recentUse.personId, person.id),
          mayUse(searchEntries.thingId, "see"),
          kinds?.length ? inArray(searchEntries.kind, kinds) : undefined,
        ),
      )
      .orderBy(desc(recentUse.at))
      .limit(limits().itemsPerPage),
);

export const noteUse = guarded(
  {
    name: "note_use",
    feature,
    kind: "save",
    touches: async (input: { id: string }) => ({ id: input.id, access: "see" }),
  },
  async (context, { id }) => {
    await used(context, id);
    return {};
  },
);

/** What this person's own things are called, even after they were put away, so they can bring one back. */
export const titlesKept = guarded({ name: "see_titles", feature: "household", kind: "read" }, async ({ db, person }, { ids }: { ids: string[] }) => {
  if (!ids.length) return {} as Record<string, string>;
  const found = await db
    .select({ id: searchEntries.thingId, title: searchEntries.title })
    .from(searchEntries)
    .innerJoin(things, eq(things.id, searchEntries.thingId))
    .where(and(inArray(searchEntries.thingId, ids), eq(things.ownerId, person.id)));
  return Object.fromEntries(found.map((each) => [each.id, each.title]));
});
