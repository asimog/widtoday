import { lostTouch } from "./keep";

export type Done<T> = { ok: true; result: T } | { ok: false; message: string };

const WORDS: Record<string, string> = {
  signed_out: "You're signed out on this device. Open your link again.",
  not_found: "That isn't there any more.",
  ask_first: "Someone needs to say yes to this first.",
  out_of_date: "Someone changed this first. Open it again to see the latest.",
};

/** Asks the server to do one of the app's own actions. A failure always comes back with words to show. */
export async function appAction<T>(name: string, input: object, basedOn: Record<string, number> = {}): Promise<Done<T>> {
  try {
    const response = await fetch(`/api/app/${name}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ input, basedOn, requestKey: crypto.randomUUID() }),
    });
    const body = (await response.json().catch(() => ({}))) as { result?: T; error?: string; message?: string };
    if (response.ok) return { ok: true, result: body.result as T };
    return { ok: false, message: body.message ?? WORDS[body.error ?? ""] ?? `That didn't work (error ${response.status}). Try again?` };
  } catch {
    lostTouch();
    return { ok: false, message: "We can't reach your home right now. Try again soon." };
  }
}
