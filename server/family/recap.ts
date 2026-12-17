import { and, desc, eq, gte, inArray, isNotNull, isNull, sql } from "drizzle-orm";
import { limits } from "@/config/limits";
import { namesOf } from "@/server/people";
import { guarded, type Context } from "@/server/permissions/guard";
import { NotFound, NotValid } from "@/server/permissions/refusals";
import { things } from "@/server/permissions/things";
import { keptOf } from "@/server/records/creations";
import { datesPast } from "@/server/records/events";
import { titlesOf } from "@/server/search/entries";
import { posts, recaps } from "./tables";

/**
 * Once a week, what the family shared becomes a short story. It uses only what everyone at home may
 * already see, so it can't tell one person what another keeps to themselves.
 */
const feature = "family";
const TOLD = ["post", "memory", "milestone", "relative", "story", "module", "photo", "drawing"];
const lately = () => sql`now() - make_interval(days => ${limits().recapDays})`;

/** What happened in the last week that everyone at home can see, in plain lines. */
async function news(context: Context) {
  const { db, person } = context;
  const made = await db.select({ id: recaps.storyId }).from(recaps).where(eq(recaps.householdId, person.household.id));
  const skip = new Set(made.map((each) => each.id));
  const found = (
    await db
      .select({ id: things.id, kind: things.kind, owner: things.ownerId })
      .from(things)
      .where(and(eq(things.householdId, person.household.id), isNotNull(things.everyone), isNull(things.deletedAt), inArray(things.kind, TOLD), gte(things.createdAt, lately())))
      .orderBy(desc(things.createdAt))
      .limit(limits().itemsPerPage * 2)
  ).filter((each) => !skip.has(each.id));
  const ids = found.map((each) => each.id);
  const [names, titles] = [await namesOf(db, found.map((each) => each.owner)), await titlesOf(context, ids)];
  const said = new Map(ids.length ? (await db.select({ id: posts.id, text: posts.text }).from(posts).where(inArray(posts.id, ids))).map((each) => [each.id, each.text]) : []);
  const kept = new Map([...(await keptOf(context, "memory")), ...(await keptOf(context, "milestone"))].map((each) => [each.id, each as unknown as { text?: string; note?: string }]));
  const photos = found.filter((each) => each.kind === "photo");
  const lines = found.flatMap((each) => {
    const who = names.get(each.owner) ?? "Someone";
    const title = titles.get(each.id)?.title ?? "";
    if (each.kind === "photo") return [];
    if (each.kind === "post") return said.get(each.id) ? [`${who} told everyone: ${said.get(each.id)!.slice(0, 300)}`] : [];
    if (each.kind === "memory") return [`${who} shared a memory, ${title}: ${(kept.get(each.id)?.text ?? "").slice(0, 400)}`];
    if (each.kind === "milestone") return [`A milestone: ${title}. ${kept.get(each.id)?.note ?? ""}`];
    if (each.kind === "relative") return [`${who} added ${title} to the family tree.`];
    return title ? [`${who} made ${each.kind === "story" ? "a story" : "something"} called ${title}.`] : [];
  });
  if (photos.length) lines.push(`${[...new Set(photos.map((each) => names.get(each.owner)))].join(" and ")} added ${photos.length} ${photos.length === 1 ? "photo" : "photos"}.`);
  const since = new Date(Date.now() - limits().recapDays * 86_400_000).toISOString().slice(0, 10);
  const shared = await datesPast(context);
  const open = shared.length ? new Set((await db.select({ id: things.id }).from(things).where(and(inArray(things.id, shared.map((each) => each.id)), isNotNull(things.everyone)))).map((each) => each.id)) : new Set();
  for (const each of shared) if (open.has(each.id) && each.date >= since) lines.push(`It was ${each.name}.`);
  return lines;
}

/** This week's story if there is one, and whether there is enough to make the next. */
export const weekSoFar = guarded({ name: "see_week", feature, kind: "read" }, async (context) => {
  const { db, person, mayUse } = context;
  const [last] = await db
    .select({ id: recaps.storyId, at: recaps.at })
    .from(recaps)
    .where(and(eq(recaps.householdId, person.household.id), mayUse(recaps.storyId, "see")))
    .orderBy(desc(recaps.at))
    .limit(1);
  const due = !last || last.at.getTime() < Date.now() - limits().recapDays * 86_400_000;
  const title = last && (await titlesOf(context, [last.id])).get(last.id)?.title;
  return {
    last: last && title ? { id: last.id, title } : null,
    // Children enjoy it, but a grown-up's visit is what makes it.
    due: due && person.role !== "child" && (await news(context)).length >= limits().recapLeast,
  };
});

export const weekNews = guarded({ name: "see_week_news", feature, kind: "read" }, async (context) => {
  if (context.person.role === "child") throw new NotFound();
  const lines = await news(context);
  if (lines.length < limits().recapLeast) throw new NotValid("There isn't enough to tell yet. Share a few things with everyone first.");
  return { lines };
});

export const keepRecap = guarded(
  { name: "keep_recap", feature, kind: "save", touches: async (input: { story: string }) => ({ id: input.story, access: "own" }) },
  async ({ db, person }, { story }) => {
    await db.insert(recaps).values({ storyId: story, householdId: person.household.id }).onConflictDoNothing();
    return { id: story };
  },
);
