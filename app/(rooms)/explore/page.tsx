import { currentSession } from "@/app/session";
import { featuresFor } from "@/server/permissions/guard";
import { personOf } from "@/server/people";
import { database } from "@/server/platform/database";
import { safely } from "@/server/log";
import { creationActions, myCollection } from "@/server/records/creations";
import { myStories } from "@/server/records/stories";
import { recentMade } from "@/server/programs";
import type { Look } from "@/shared/looks";
import { Explore } from "./Explore";

export default async function ExplorePage() {
  const session = await currentSession();
  if (!session) return null;
  const given = await safely("Opening Explore", async () => {
    const db = await database();
    const person = (await personOf(db, session))!;
    const has = new Set((await featuresFor(db, person)).filter((each) => each.answer !== "off").map((each) => each.id));
    return {
      stories: has.has("stories") ? await myStories(session, {}) : [],
      made: await recentMade(session, {}),
      characters: has.has("characters") ? ((await creationActions.character.list(session, {})) as unknown as { id: string; name: string; drawn?: Look; version: number }[]) : null,
      collection: has.has("collections") ? (await myCollection(session, {})).map(({ id, kind, name }) => ({ id, kind, name })) : [],
    };
  });
  return <Explore {...given} />;
}
