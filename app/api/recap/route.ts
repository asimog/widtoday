import { failureFrom } from "@/agent/failures";
import { makeRecap } from "@/agent/recap";
import { answer, jsonBody } from "@/app/session";
import { AskFirst, NotFound, NotValid } from "@/server/permissions/refusals";

export const maxDuration = 300;

/** Tells the story of the family's week. */
export async function POST(request: Request) {
  return answer(async (session) => {
    if (!(await jsonBody(request))) throw new NotValid("That couldn't be used. Try again.");
    try {
      return Response.json(await makeRecap(session));
    } catch (error) {
      if (error instanceof NotValid || error instanceof NotFound || error instanceof AskFirst) throw error;
      return Response.json({ error: "failed", ...failureFrom(error) }, { status: 502 });
    }
  });
}
