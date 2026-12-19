import type { LibrarySpec, LibraryJSONSchema } from "@openuidev/lang-core";
import { OpenUIClient } from "@openuidev/server";
import { env } from "@/config/env";

type Spec = LibrarySpec & { schema: LibraryJSONSchema };

/** How long a rate limit lasts before repair is tried again. */
const COOLING = 30_000;

export function repairPrice() {
  return env().repair?.price;
}

/** Repair mends a screen's language. It can't write a screen that isn't there, and refuses an empty one. */
export const repairable = (program: string) => /^\s*root\s*=/m.test(program);

/**
 * The repair service counts requests, not screens: one at a time, and after it says it is at its
 * limit, nothing is sent until its quiet spell is over. A burst of screens that all need mending is
 * common, and sending them together is what earns the error.
 */
let turn: Promise<unknown> = Promise.resolve();
let quietUntil = 0;
function oneAtATime<T>(work: () => Promise<T>): Promise<T> {
  const next = turn.then(work, work);
  turn = next.then(() => undefined, () => undefined);
  return next;
}

/**
 * Sends one broken program, and only the program, to be repaired. Returns the whole program, or
 * null if it couldn't be fixed, has no screen to mend, repair isn't set up, or the service is
 * resting after a rate limit.
 */
export async function repairProgram(library: Spec, program: string, signal?: AbortSignal) {
  const { repair } = env();
  // The endpoint refuses a generation over 100,000 characters; leave room for its own wrapper.
  if (!repair || !repairable(program) || program.length > 95_000 || Date.now() < quietUntil) return null;
  const { origin } = new URL(repair.baseUrl);
  try {
    const result = await oneAtATime(() => {
      // An earlier screen in the queue may have just been told to wait.
      if (Date.now() < quietUntil) return Promise.resolve(null);
      const autofix = new OpenUIClient({ apiKey: repair.apiKey, baseUrl: origin }).ai.createAutofix({ library });
      return autofix.fix({ generation: program, signal });
    });
    return result ? { status: result.status, content: result.content } : null;
  } catch (error) {
    if ((error as { status?: number }).status === 429) quietUntil = Date.now() + COOLING;
    throw error;
  }
}
