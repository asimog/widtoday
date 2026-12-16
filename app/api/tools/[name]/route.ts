import { z } from "zod/v4";
import { runTool } from "@/agent/tools";
import { answer, jsonBody } from "@/app/session";
import { NotValid } from "@/server/permissions/refusals";

const body = z.object({
  input: z.record(z.string(), z.unknown()),
  basedOn: z.record(z.string(), z.number()).default({}),
  requestKey: z.uuid(),
});

/** The only door for a screen's loads and saves. */
export async function POST(request: Request, { params }: { params: Promise<{ name: string }> }) {
  return answer(async (session) => {
    const given = body.safeParse(await jsonBody(request));
    if (!given.success) throw new NotValid("That couldn't be used. Try again.");
    const { name } = await params;
    const { input, ...call } = given.data;
    return Response.json(await runTool(session, "screen", name, input, call));
  });
}
