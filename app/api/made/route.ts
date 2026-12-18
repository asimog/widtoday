import { z } from "zod/v4";
import { answer, jsonBody } from "@/app/session";
import { madeForStory } from "@/server/made";
import { NotValid } from "@/server/permissions/refusals";

export const maxDuration = 300;

const body = z.object({ story: z.uuid(), part: z.string().max(60), kind: z.enum(["picture", "narration"]), scene: z.string().max(2000).optional(), page: z.number().int().min(1).max(200).optional() });

/** A picture or a reading for part of a story. An empty answer means: use the drawing, or the browser's own voice. */
export async function POST(request: Request) {
  return answer(async (session) => {
    const given = body.safeParse(await jsonBody(request));
    if (!given.success) throw new NotValid("That couldn't be used. Try again.");
    const made = await madeForStory(session, given.data);
    if (!made) return new Response(null, { status: 204 });
    return new Response(made.body as BodyInit, { headers: { "content-type": made.type, "cache-control": "private, no-store", "x-content-type-options": "nosniff" } });
  });
}
