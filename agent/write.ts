import { APICallError, RetryError, streamText, type LanguageModelUsage } from "ai";
import { Stopped } from "@/agent/failures";
import { programIn } from "@/agent/edit";
import { promptVersion } from "@/agent/prompt";
import { limits } from "@/config/limits";
import { reserve } from "@/server/jobs";
import { costOf, mostItCanCost, type ChosenModel } from "@/server/platform/models";
import { checkProgram, mendWords, type CheckedProgram, type CheckWith, type Problem } from "@/server/programs/check";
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
  signal: AbortSignal;
  note: (words: string) => void;
  /** Shows what has been written so far, as it is written. */
  show?: (source: string) => void;
};

export const reasonsIn = (problems: Problem[]) => problems.slice(0, 10).map(({ message, statement }) => (statement ? `${statement}: ${message}` : message));

/** Holds back what something could cost, does it, then keeps what it really cost. */
export async function spending<T>(
  given: { householdId: string; jobId: string; model: ChosenModel; prompt: string; calls: number },
  work: (spend: (usage: LanguageModelUsage) => void) => Promise<T>,
): Promise<T> {
  const { model, prompt, calls } = given;
  const most = mostItCanCost(model.price, prompt.length + limits().aiAnswerTokens * 2, limits().aiAnswerTokens);
  const held = await reserve({ householdId: given.householdId, jobId: given.jobId, model: model.id, promptVersion: promptVersion(prompt), dollars: most * calls });
  const started = Date.now();
  let dollars = 0;
  let steps = 0;
  let refused = false;
  try {
    return await work((usage) => {
      dollars += costOf(model.price, usage);
      steps++;
    });
  } catch (error) {
    const last = RetryError.isInstance(error) ? error.lastError : error;
    refused = APICallError.isInstance(last) && last.statusCode !== undefined;
    throw error;
  } finally {
    // A call that was made and never said what it used is taken to have used the most it could.
    await held.settle({ dollars: steps || refused ? dollars : most, milliseconds: Date.now() - started, steps });
  }
}

export async function writeExperience({ householdId, jobId, model, library, system, prompt, checks, also, signal, note, show }: Writing): Promise<CheckedProgram> {
  return spending({ householdId, jobId, model, prompt: system + prompt, calls: 2 }, async (spend) => {
    const messages: { role: "user" | "assistant"; content: string }[] = [{ role: "user", content: prompt }];
    let wrong: string[] = [];
    for (const attempt of [1, 2]) {
      const result = streamText({
        onError: () => {},
        model: model.model, instructions: system, messages, maxOutputTokens: limits().aiAnswerTokens, reasoning: model.reasoning ?? "none",
        temperature: library === "discover" || library === "module" ? 0.2 : library === "treasure" ? 0.4 : 0.8, maxRetries: 2, abortSignal: signal,
      });
      let text = "";
      for await (const part of result.stream) {
        if (part.type === "text-delta") {
          text += part.text;
          if (show && part.text.includes("\n")) show(programIn(text));
        } else if (part.type === "error") throw part.error;
        else if (part.type === "abort") throw new DOMException("Stopped", "AbortError");
      }
      spend(await result.usage);
      const source = mendWords(programIn(text) || text.replace(/^```[\w-]*\n?|```\s*$/g, "").trim(), library);
      const { program, problems } = await checkProgram(source, { tools: [], trackerFields: new Map(), ...checks }, library);
      wrong = program ? (also?.(program) ?? []) : reasonsIn(problems);
      if (program && !wrong.length) return program;
      if (attempt === 1) {
        note(`The first try didn't pass the checks: ${wrong.join(" ")}`);
        messages.push({ role: "assistant", content: text }, { role: "user", content: `That can't be used, for these reasons:\n${wrong.join("\n")}\n\nWrite the whole program again with only these things put right.` });
      }
    }
    throw new Stopped("We couldn't make that. Nothing you already had has changed. Try again?", [`The second try didn't pass either: ${wrong.join(" ")}`]);
  });
}
