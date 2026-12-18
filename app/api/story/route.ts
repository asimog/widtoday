import { after } from "next/server";
import { z } from "zod/v4";
import { failureFrom } from "@/agent/failures";
import { continueToldStory, prepareStory } from "@/agent/stories";
import { answer, jsonBody } from "@/app/session";
import { NotValid } from "@/server/permissions/refusals";

export const maxDuration = 300;

const body = z.object({ id: z.uuid(), together: z.boolean().optional(), more: z.boolean().optional() });

/** Answers as soon as the part someone is on is written. The two that could follow are finished afterwards. */
export async function POST(request: Request) {
  return answer(async (session) => {
    const given = body.safeParse(await jsonBody(request));
    if (!given.success) throw new NotValid("That couldn't be used. Check it and try again.");
    // A told story's next pages. It answers when they are written, and how many there are now.
    if (given.data.more) {
      try {
        return Response.json(await continueToldStory(session, { id: given.data.id }));
      } catch (error) {
        return Response.json({ error: "failed", ...failureFrom(error) }, { status: 502 });
      }
    }
    return new Promise<Response>((resolve) => {
      const work = prepareStory(session, given.data, () => resolve(Response.json({ ready: true }))).catch((error) => {
        // If theirs was ready already, this changes nothing, and the next press tries again.
        resolve(Response.json({ error: "failed", ...failureFrom(error) }, { status: 502 }));
      });
      after(() => work);
    });
  });
}
