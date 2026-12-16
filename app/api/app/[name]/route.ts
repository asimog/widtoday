import { z } from "zod/v4";
import { runAppAction } from "@/app/app-actions";
import { answer, jsonBody } from "@/app/session";
import { NotValid } from "@/server/permissions/refusals";

const body = z.object({
  input: z.record(z.string(), z.unknown()).default({}),
  basedOn: z.record(z.string(), z.number()).default({}),
  requestKey: z.uuid().optional(),
});

/** What the app's own screens load and save. Generated screens use /api/tools instead. */
export async function POST(request: Request, { params }: { params: Promise<{ name: string }> }) {
  return answer(async (session) => {
    const given = body.safeParse(await jsonBody(request));
    if (!given.success) throw new NotValid("That couldn't be used. Try again.");
    const { name } = await params;
    const { input, ...call } = given.data;
    return Response.json({ result: (await runAppAction(session, name, input, call)) ?? null });
  });
}
