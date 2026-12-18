import { APICallError, RetryError, streamText, type LanguageModelUsage } from "ai";
import { Stopped } from "@/agent/failures";
import { closed, programIn } from "@/agent/edit";
import { patiently } from "@/agent/patience";
import { promptVersion } from "@/agent/prompt";
import { limits } from "@/config/limits";
import { reserve } from "@/server/jobs";
import { type ChosenModel, costOf, mostItCanCost, reasoningFor } from "@/server/platform/models";
import { repairPrice, repairProgram } from "@/server/platform/repair";
import { specs } from "@/server/programs/libraries";
import { checkProgram, mendWords, type CheckedProgram, type CheckWith, type Problem } from "@/server/programs/check";
import { mergeStatements } from "@openuidev/lang-core";
import type { LibraryId } from "@/shared/experiences";

/** One asking of the model for an experience: the program, checked, with one more try if it isn't right. */
export type Writing = {
  householdId: string;
  jobId: string;
  model: ChosenModel;
  library: LibraryId;
  system: string;
  prompt: string;
  checks: Pick<CheckWith, "mayUse" | "hiddenWords" | "blocked"> & Partial<CheckWith>;
  /** Anything else that has to be true of this one. Returns what is wrong. */
  also?: (program: string) => string[];
  /** The program being changed. Then only the lines that change are asked for, and they are joined to it. */
  onto?: string;
  /** Puts right small slips in what was written, before it is checked. */
  mend?: (source: string) => string;
  signal: AbortSignal;
  note: (words: string) => void;
  /** Shows what has been written so far, as it is written. */
  show?: (source: string) => void;
};

export const reasonsIn = (problems: Problem[]) => problems.slice(0, 10).map(({ message, statement }) => (statement ? `${statement}: ${message}` : message));

/** Holds back what something could cost, does it, then keeps what it really cost. */
export async function spending<T>(
  given: { householdId: string; jobId: string; model: ChosenModel; prompt: string; calls: number; repairs?: number },
  work: (spend: (usage: LanguageModelUsage) => void, didRepair: () => void) => Promise<T>,
): Promise<T> {
  const { model, prompt, calls, repairs = 0 } = given;
  const eachRepair = repairPrice() ?? 0;
  const most = mostItCanCost(model.price, prompt.length + limits().aiAnswerTokens * 2, limits().aiAnswerTokens);
  const held = await reserve({ householdId: given.householdId, jobId: given.jobId, model: model.id, promptVersion: promptVersion(prompt), dollars: most * calls + repairs * eachRepair });
  const started = Date.now();
  let dollars = 0;
  let steps = 0;
  let mended = 0;
  let refused = false;
  try {
    return await work(
      (usage) => {
        dollars += costOf(model.price, usage);
        steps++;
      },
      () => {
        mended++;
      },
    );
  } catch (error) {
    const last = RetryError.isInstance(error) ? error.lastError : error;
    refused = APICallError.isInstance(last) && last.statusCode !== undefined;
    throw error;
  } finally {
    // A call that was made and never said what it used is taken to have used the most it could.
    await held.settle({ dollars: (steps || refused ? dollars : most) + mended * eachRepair, milliseconds: Date.now() - started, steps });
  }
}

export async function writeExperience({ householdId, jobId, model, library, system, prompt, checks, also, mend, onto, signal, note, show }: Writing): Promise<CheckedProgram> {
  return spending({ householdId, jobId, model, prompt: system + prompt, calls: 2, repairs: 1 }, async (spend, didRepair) => {
    const messages: { role: "user" | "assistant"; content: string }[] = [{ role: "user", content: prompt }];
    let wrong: string[] = [];
    for (const attempt of [1, 2]) {
      const { text, usage, ended } = await patiently(signal, async (signal, heard) => {
        const result = streamText({
          onError: () => {},
          model: model.model, instructions: system, messages, maxOutputTokens: limits().aiAnswerTokens, reasoning: reasoningFor("experience"),
          temperature: library === "discover" || library === "module" ? 0.2 : library === "learn" || library === "memory" ? 0.4 : 0.8, maxRetries: 2, abortSignal: signal,
        });
        let text = "";
        for await (const part of result.stream) {
          heard();
          if (part.type === "text-delta") {
            text += part.text;
            if (show && part.text.includes("\n")) show(onto ? `${onto}\n${programIn(text) || text}` : programIn(text));
          } else if (part.type === "error") throw part.error;
          else if (part.type === "abort") throw new DOMException("Stopped", "AbortError");
        }
        return { text, usage: await result.usage, ended: (await result.finishReason) !== "length" };
      });
      spend(usage);
      // When it changed its mind half way, the last program is the one it meant.
      const said = programIn(text) || text.replace(/^```[\w-]*\n?|```\s*$/g, "").trim();
      const whole = ended ? closed(said) : said;
      const plain = mendWords(onto ? whole : whole.slice(Math.max(0, whole.search(/^root = (?![\s\S]*^root = )/m))), library);
      const joined = onto ? mergeStatements(onto, plain) || plain : plain;
      const source = mend?.(joined) ?? joined;
      const first = await checkProgram(source, { tools: [], trackerFields: new Map(), ...checks }, library);
      const { program, problems } = first;
      wrong = program ? (also?.(program) ?? []) : reasonsIn(problems);
      if (program && !wrong.length) return program;

      // The language is broken, so the repair service sees the program and nothing else. If it can
      // mend it, that is the answer. If it isn't set up, fails or is stopped, carry on as before.
      if (attempt === 1 && problems.some((problem) => problem.from === "language")) {
        try {
          const fixed = await repairProgram(specs[library], source, signal);
          if (fixed) {
            didRepair();
            const mended = fixed.content ? await checkProgram(programIn(fixed.content) || fixed.content, { tools: [], trackerFields: new Map(), ...checks }, library) : null;
            if (mended?.program) {
              const stillWrong = also?.(mended.program) ?? [];
              if (!stillWrong.length) {
                show?.(mended.program);
                return mended.program;
              }
              wrong = stillWrong;
            } else if (fixed.content) {
              note("The repair service mended it, but it still didn't pass the checks.");
            } else {
              note("The repair service couldn't mend the first try.");
            }
          }
        } catch (error) {
          if (signal.aborted) throw error;
          note(`Repair didn't work: ${repairTrouble(error)}`);
        }
      }

      if (attempt === 1) {
        note(`The first try didn't pass the checks: ${wrong.join(" ")}`);
        messages.push({ role: "assistant", content: text }, { role: "user", content: `That can't be used, for these reasons:\n${wrong.join("\n")}\n\n${onto ? "Write the lines that change again" : "Write the whole program again"} with only these things put right.` });
      }
    }
    throw new Stopped("We couldn't make that. Nothing you already had has changed. Try again?", [`The second try didn't pass either: ${wrong.join(" ")}`]);
  });
}

function repairTrouble(error: unknown) {
  const { status, code, message } = error as { status?: number; code?: string; message?: string };
  if (status === 429) return "the repair service is limiting how much we can ask (error 429).";
  if (status) return `the repair service answered with error ${status}${code ? ` (${code})` : ""}.`;
  return `${message ?? "the repair service couldn't be reached"}.`;
}
