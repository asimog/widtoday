import { z } from "zod/v4";
import { homeView } from "@/app/home-view";
import { answer, jsonBody } from "@/app/session";
import { NotValid } from "@/server/permissions/refusals";
import { addToHome } from "@/server/programs";

const body = z.object({ module: z.uuid(), requestKey: z.uuid() });

export async function GET() {
  return answer(async (session) => Response.json(await homeView(session)));
}

/** Puts a module on the home. */
export async function POST(request: Request) {
  return answer(async (session) => {
    const given = body.safeParse(await jsonBody(request));
    if (!given.success) throw new NotValid("That couldn't be added. Try again.");
    await addToHome(session, { id: given.data.module }, { requestKey: given.data.requestKey });
    return Response.json(await homeView(session));
  });
}
