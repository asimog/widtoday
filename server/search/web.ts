import { limits } from "@/config/limits";
import { and, count, eq, gte, sql } from "drizzle-orm";
import { guarded, type Context } from "@/server/permissions/guard";
import { NotValid } from "@/server/permissions/refusals";
import { searchPages, searchPictures } from "@/server/platform/search";
import { lookups } from "./tables";

const feature = "web";

async function countOne({ db, person }: Context, kind: "web" | "pictures") {
  const most = kind === "web" ? limits().webSearchesPerMonth : limits().pictureSearchesPerMonth;
  const [used] = await db
    .select({ count: count() })
    .from(lookups)
    .where(and(eq(lookups.householdId, person.household.id), eq(lookups.kind, kind), gte(lookups.at, sql`date_trunc('month', now())`)));
  if (used!.count >= most) throw new NotValid(`This month's ${most} web searches have been used. They start again next month.`);
  await db.insert(lookups).values({ householdId: person.household.id, kind });
}

/**
 * Looks something up on the web. A child's search reaches only the sites the household has approved,
 * and with none approved it doesn't run at all.
 */
export const lookUp = guarded(
  { name: "look_up", feature, kind: "read" },
  async (context, { query }: { query: string }) => {
    const { person } = context;
    const { childSites, webPageCharacters } = limits();
    const sites = person.role === "child" ? childSites : null;
    if (sites && !sites.length) throw new NotValid("No websites have been approved for children yet. Ask the person who runs your home.");
    await countOne(context, "web");
    const found = await searchPages(query, 5, sites);
    return found.map(({ title, url, text, published_date }) => ({
      title,
      source: new URL(url).hostname.replace(/^www\./, ""),
      url,
      text: (text ?? "").slice(0, webPageCharacters),
      published: published_date ?? null,
    }));
  },
);

/** Pictures from the web. Results can't be limited to approved sites, so children don't have it. */
export const lookUpPictures = guarded(
  { name: "look_up_pictures", feature, kind: "read", roles: ["owner", "owner_delegate", "adult", "grandparent"] },
  async (context, { query }: { query: string }) => {
    await countOne(context, "pictures");
    const found = await searchPictures(query, 8);
    return found.map(({ title, image_url, page_url, source, width, height, thumbnail_url }) => ({
      title, picture: image_url, small: thumbnail_url ?? image_url, page: page_url, source, width: width ?? null, height: height ?? null,
    }));
  },
);
