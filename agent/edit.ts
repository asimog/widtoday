import { mergeStatements } from "@openuidev/lang-core";
import { changedStatements, statementsOf } from "@/server/programs/check";

/** The program inside an answer. Words around it are dropped here and never reach anyone. */
export function programIn(answer: string): string {
  const fenced = [...answer.matchAll(/```[\w-]*[ \t]*\r?\n([\s\S]*?)(?:```|$)/g)].map((match) => match[1]!.trim());
  const block = fenced.filter((each) => /^\$?\w+\s*=/m.test(each)).at(-1);
  if (block) return block;
  return /^\s*root\s*=/.test(answer) ? answer.trim() : "";
}

/** Closes brackets left open at the very end, which the AI sometimes forgets. Only for an answer that really had finished. */
export function closed(program: string): string {
  const open: string[] = [];
  let quoted = false;
  for (let at = 0; at < program.length; at++) {
    const letter = program[at]!;
    if (quoted) {
      if (letter === "\\") at++;
      else if (letter === '"') quoted = false;
    } else if (letter === '"') quoted = true;
    else if ("([{".includes(letter)) open.push(letter === "(" ? ")" : letter === "[" ? "]" : "}");
    else if (")]}".includes(letter) && open.at(-1) === letter) open.pop();
  }
  // A few are a slip. More, or open quotes, means something larger went wrong.
  return quoted || open.length > 3 ? program : program + open.reverse().join("");
}

export type Edit = { source: string; changes: ReturnType<typeof changedStatements> };

/** Joins changed lines to a program. Null if the answer rewrote the screen instead of changing it. */
export function applyEdit(before: string, patch: string): Edit | null {
  const source = mergeStatements(before, patch);
  const changes = changedStatements(before, source);
  const { length } = statementsOf(before);
  // root always changes when something is added. More than half of the rest is a rewrite.
  const rewritten = changes.changed.filter((name) => name !== "root").length;
  if (length > 3 && rewritten > (length - 1) / 2) return null;
  return { source, changes };
}
