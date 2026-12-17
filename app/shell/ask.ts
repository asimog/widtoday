import { appAction } from "./app-action";
import { lostTouch } from "./keep";
import type { CardId } from "@/shared/experiences";
import type { AskEvent } from "@/shared/programs";

export type AskBody = {
  request: string;
  moduleId?: string;
  makeNew?: boolean;
  /** The card they started from and how it should look. The server decides what those mean. */
  card?: CardId;
  style?: string | null;
  /** A story that is already there: change it, give it choices, or tell it as it went. */
  story?: { id: string; does: "change" | "choices" | "tell" };
  /** Asked inside an app, which keeps to its subject. */
  appId?: string;
  /** From the card that makes a whole app. */
  newApp?: boolean;
  /** Asked inside a chat, for everyone in it. */
  chat?: { person: string } | { group: string };
};

/** Sends a request and calls `on` for each thing that happens, as it happens. */
export async function askWidToday(body: AskBody, on: (event: AskEvent) => void) {
  const failed = (message: string, details: string[] = []) => on({ type: "failed", message, details });
  try {
    const response = await fetch("/api/ask", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!response.ok || !response.body) {
      const { message } = (await response.json().catch(() => ({}))) as { message?: string };
      return failed(message ?? "That didn't work. Try again?", [`WidToday answered with error ${response.status}.`]);
    }
    let finished = false;
    let rest = "";
    const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
    for (let part = await reader.read(); !part.done; part = await reader.read()) {
      const lines = (rest + part.value).split("\n");
      rest = lines.pop()!;
      for (const line of lines) {
        const event = JSON.parse(line) as AskEvent;
        finished ||= !["job", "state", "preview", "note"].includes(event.type);
        on(event);
      }
    }
    if (!finished) failed("We lost touch before this finished. Open your home again to see if it's there.");
  } catch {
    lostTouch();
    failed("We can't reach your home right now. Try again soon.");
  }
}

/** Stops a request. Says what went wrong if it couldn't. */
export async function stopRequest(id: string): Promise<string | null> {
  const done = await appAction("stop_job", { id });
  return done.ok ? null : done.message;
}
