import { answer } from "@/app/session";
import { limits } from "@/config/limits";
import { personOf } from "@/server/people";
import { database } from "@/server/platform/database";
import { listen, liveIsOn } from "@/server/platform/live";
import { NotFound, SignedOut } from "@/server/permissions/refusals";

export const maxDuration = 300;

/** Says that something changed, never what. Only there when live updates are turned on. */
export async function GET(request: Request) {
  return answer(async (session) => {
    if (!liveIsOn()) throw new NotFound();
    const person = await personOf(await database(), session);
    if (!person) throw new SignedOut();
    const encoder = new TextEncoder();
    let stop = () => {};
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        const say = (text: string) => controller.enqueue(encoder.encode(text));
        say(": here\n\n");
        const quiet = listen(person.household.id, (topic) => say(`data: ${topic}\n\n`));
        const beat = setInterval(() => say(": still here\n\n"), 25_000);
        // The browser opens it again by itself, and that checks who they are again.
        const end = setTimeout(() => (stop(), controller.close()), limits().liveSeconds * 1000);
        stop = () => (quiet(), clearInterval(beat), clearTimeout(end));
      },
      cancel: () => stop(),
    });
    request.signal.addEventListener("abort", () => stop());
    return new Response(body, { headers: { "content-type": "text/event-stream", "cache-control": "no-store" } });
  });
}
