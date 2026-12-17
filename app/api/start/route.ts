import { after } from "next/server";
import { failureFrom } from "@/agent/failures";
import { startHome } from "@/agent/homes";
import { answer, jsonBody } from "@/app/session";
import { logFailure } from "@/server/log";
import { NotValid } from "@/server/permissions/refusals";
import type { StartEvent } from "@/shared/programs";

export const maxDuration = 300;

/** Builds a new home once, and says how far it is, one JSON object on each line. */
export async function POST(request: Request) {
  return answer(async (session) => {
    if (!(await jsonBody(request))) throw new NotValid("That couldn't be used. Try again.");
    const encoder = new TextEncoder();
    let controller: ReadableStreamDefaultController<Uint8Array> | null = null;
    const stream = new ReadableStream<Uint8Array>({ start: (given) => void (controller = given), cancel: () => void (controller = null) });
    const send = (event: StartEvent) => controller?.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
    const work = startHome(session, send)
      .catch((error) => {
        logFailure("Setting up a home", error);
        send({ type: "failed", message: failureFrom(error).message });
      })
      .finally(() => controller?.close());
    // Closing the page doesn't stop it.
    after(() => work);
    return new Response(stream, { headers: { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store" } });
  });
}
