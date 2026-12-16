import type { AskEvent } from "@/shared/programs";

/** Sends a request and calls `on` for each thing that happens, as it happens. */
export async function askWidToday(body: { request: string; moduleId?: string }, on: (event: AskEvent) => void) {
  const failed = (message: string) => on({ type: "failed", message });
  try {
    const response = await fetch("/api/ask", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!response.ok || !response.body) {
      const { message } = (await response.json().catch(() => ({}))) as { message?: string };
      return failed(message ?? "That didn't work. Try again?");
    }
    let finished = false;
    let rest = "";
    const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
    for (let part = await reader.read(); !part.done; part = await reader.read()) {
      const lines = (rest + part.value).split("\n");
      rest = lines.pop()!;
      for (const line of lines) {
        const event = JSON.parse(line) as AskEvent;
        finished ||= event.type !== "job" && event.type !== "state" && event.type !== "preview";
        on(event);
      }
    }
    if (!finished) failed("We lost touch before this finished. Open your home again to see if it's there.");
  } catch {
    failed("We can't reach your home right now. Try again soon.");
  }
}
