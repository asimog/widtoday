import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { limits } from "@/config/limits";

/**
 * The testing limit covers every run and every database on this computer, so its total is kept
 * in one small file. Used only when AI_TEST_SPEND_LIMIT is set.
 */
const file = path.join(process.cwd(), ".data", "ai-test-spend.json");

export function testSpent(): number {
  let text: string;
  try {
    text = readFileSync(file, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return 0;
    throw error;
  }
  const { dollars } = JSON.parse(text) as { dollars: unknown };
  if (typeof dollars !== "number") throw new Error("The record of test spending can't be read.");
  return dollars;
}

/** Adds to the total, or gives some back with a negative amount. False if it would pass the limit. */
export function spendFromTestBudget(dollars: number): boolean {
  const limit = limits().aiTestSpend;
  if (limit === null) return true;
  const total = testSpent() + dollars;
  if (dollars > 0 && total > limit) return false;
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify({ dollars: Math.max(total, 0) }));
  return true;
}
