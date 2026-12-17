import { eq } from "drizzle-orm";
import type { Database } from "@/server/platform/database";
import { storyParts } from "./tables";

/** Every page of a story as it was written, for keeping what it shows in step with who it is shared with. */
export async function storyPages(db: Database, id: string) {
  return (await db.select({ scene: storyParts.scene }).from(storyParts).where(eq(storyParts.storyId, id))).map((each) => each.scene ?? "").join("\n");
}
