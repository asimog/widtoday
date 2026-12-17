import { z } from "zod/v4";
import { understandPlan } from "@/agent/plan";
import { answer, jsonBody } from "@/app/session";
import { NotValid } from "@/server/permissions/refusals";
import { seePlan } from "@/server/records/planning";

export const maxDuration = 300;
const input = z.object({ words: z.string().max(4000), about: z.string().max(260).optional() });

/** Anyone but the two who may plan gets what they would for an address that was never here. */
export async function POST(request: Request) {
  return answer(async (session) => {
    const given = input.safeParse(await jsonBody(request));
    if (!given.success) {
      // Who may be here is settled before anything is said about what was sent.
      await seePlan(session, {});
      throw new NotValid("That couldn't be used. Try again.");
    }
    const stream = await understandPlan(session, given.data, request.signal);
    return new Response(stream, { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store", "x-accel-buffering": "no" } });
  });
}
