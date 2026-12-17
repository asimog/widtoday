import { after } from "next/server";
import { z } from "zod/v4";
import { failureFrom } from "@/agent/failures";
import { ask } from "@/agent/run";
import { answer, jsonBody } from "@/app/session";
import { NotValid } from "@/server/permissions/refusals";
import { keepRun } from "@/server/jobs/runs";
import { CARDS } from "@/shared/experiences";
import type { AskEvent } from "@/shared/programs";

export const maxDuration = 300;

const body = z.object({
  request: z.string(),
  moduleId: z.uuid().optional(),
  makeNew: z.boolean().optional(),
  card: z.enum(CARDS).optional(),
  appId: z.uuid().optional(),
  newApp: z.boolean().optional(),
  story: z.object({ id: z.uuid(), does: z.enum(["change", "choices", "tell"]) }).optional(),
  style: z.string().max(40).nullish(),
  chat: z.union([z.strictObject({ person: z.uuid() }), z.strictObject({ group: z.uuid() })]).optional(),
});

/** Starts a request and sends what happens, one JSON object on each line. */
export async function POST(request: Request) {
  return answer(async (session) => {
    const given = body.safeParse(await jsonBody(request));
    if (!given.success) throw new NotValid("Type what you'd like first.");

    const encoder = new TextEncoder();
    let controller: ReadableStreamDefaultController<Uint8Array> | null = null;
    const stream = new ReadableStream<Uint8Array>({
      start: (given) => void (controller = given),
      cancel: () => void (controller = null),
    });
    const send = (event: AskEvent) => controller?.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));

    const work = ask(session, given.data, { send, onTrace: keepRun })
      .catch((error) => {
        send({ type: "failed", ...failureFrom(error) });
      })
      .finally(() => controller?.close());
    // Closing the page doesn't stop the work, for as long as the host allows.
    after(() => work);

    return new Response(stream, {
      headers: { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store" },
    });
  });
}
