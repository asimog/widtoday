import type { LibrarySpec, LibraryJSONSchema } from "@openuidev/lang-core";
import { OpenUIClient } from "@openuidev/server";
import { env } from "@/config/env";

type Spec = LibrarySpec & { schema: LibraryJSONSchema };

export function repairPrice() {
  return env().repair?.price;
}

/** Repair mends a screen's language. It can't write a screen that isn't there, and refuses an empty one. */
export const repairable = (program: string) => /^\s*root\s*=/m.test(program);

/**
 * Sends one broken program, and only the program, to be repaired. Returns the whole program, or
 * null if it couldn't be fixed, has no screen to mend, or repair isn't set up.
 */
export async function repairProgram(library: Spec, program: string, signal?: AbortSignal) {
  const { repair } = env();
  if (!repair || !repairable(program)) return null;
  const { origin } = new URL(repair.baseUrl);
  const autofix = new OpenUIClient({ apiKey: repair.apiKey, baseUrl: origin }).ai.createAutofix({ library });
  const result = await autofix.fix({ generation: program, signal });
  return { status: result.status, content: result.content };
}
