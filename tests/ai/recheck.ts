/** Runs the checker over every answer kept so far, without calling the AI. Usage: npx tsx tests/ai/recheck.ts */
import { globSync, readFileSync } from "node:fs";
import { toolWork } from "@/agent/tools";
import { checkModule } from "@/server/programs/check";

let passed = 0;
let total = 0;
for (const file of globSync(".data/ai-runs/{wider-*,2026-*}/*.json")) {
  const { source } = JSON.parse(readFileSync(file, "utf8")) as { source?: string };
  if (!source) continue;
  total++;
  const { problems } = await checkModule(source, {
    tools: toolWork.map(({ tool }) => tool).filter((tool) => tool.usedBy === "screen"),
    mayUse: async () => true,
    trackerFields: new Map(),
    hiddenWords: [],
  });
  if (problems.length) console.log(file, problems);
  else passed++;
}
console.log(`${passed} of ${total} saved answers still pass.`);
