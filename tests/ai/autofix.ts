/**
 * Does Autofix keep queries, saves and $variables? Sends working programs, then the same ones with
 * one deliberate fault, and compares every other statement. Usage: npm run test:ai:autofix
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { programIn } from "@/agent/edit";
import { EXAMPLE_LIST, EXAMPLE_TRACKER, recipes } from "@/agent/recipes";
import { toolWork } from "@/agent/tools";
import { spendFromTestBudget, testSpent } from "@/server/jobs/test-budget";
import { repairPrice, repairProgram } from "@/server/platform/repair";
import { changedStatements, checkModule, librarySpec, statementsOf } from "@/server/programs/check";

const price = repairPrice();
if (price === undefined) throw new Error("Set REPAIR_API_KEY, REPAIR_BASE_URL and REPAIR_PRICE first.");

const checks = {
  tools: toolWork.map(({ tool }) => tool).filter((tool) => tool.usedBy === "screen"),
  mayUse: async (id: string) => id === EXAMPLE_LIST || id === EXAMPLE_TRACKER,
  trackerFields: new Map([[EXAMPLE_TRACKER, ["book", "pages"]]]),
  hiddenWords: [],
};

const [list, books, reading, saving] = recipes.map((recipe) => recipe.program) as [string, string, string, string];
const swap = (program: string, from: string, to: string) => {
  if (!program.includes(from)) throw new Error(`The example no longer has ${from}`);
  return program.replace(from, to);
};
const inlineQuery = `@Count(Query("list_items", {list: "${EXAMPLE_LIST}"}, {rows: []}).rows) == 0`;

const cases = [
  ...[list, books, reading, saving].map((right) => ({ fault: "none", right, sent: right })),
  { fault: "unknown component", right: list, sent: swap(list, "TextBox(", "Input(") },
  { fault: "unknown component", right: reading, sent: swap(reading, "Stat(", "Metric(") },
  { fault: "undefined name", right: list, sent: swap(list, "empty, rows]", "empty, rows, footer]") },
  { fault: "undefined name", right: books, sent: swap(books, "countText, rows", "countText, rows, hint") },
  { fault: "defined but not shown", right: reading, sent: `${reading}\nextra = Text("More to come")` },
  { fault: "cut off", right: list, sent: list.slice(0, -18) },
  { fault: "cut off", right: reading, sent: reading.slice(0, -24) },
  { fault: "query inside a component", right: list, sent: swap(list, "@Count(items.rows) == 0", inlineQuery) },
  { fault: "missing required value", right: saving, sent: swap(saving, "$monthly, 500, 10000, 100", "$monthly") },
  { fault: "wrong choice of word", right: books, sent: swap(books, '"good") : null', '"excellent") : null') },
  { fault: "unknown function", right: reading, sent: swap(reading, "@Sum(", "@Total(") },
];

const before = testSpent();
const folder = `.data/ai-runs/autofix-${new Date().toISOString().slice(0, 19).replaceAll(":", "-")}`;
mkdirSync(folder, { recursive: true });
const isData = (text: string) => /^\$|=\s*(Query|Mutation)\(/.test(text);

console.log("| Fault | Autofix said | Passes our checks | Queries, saves and $variables kept | Other lines that differ |");
console.log("|---|---|---|---|---|");
for (const [index, { fault, right, sent }] of cases.entries()) {
  if (!spendFromTestBudget(price)) throw new Error("The testing limit is reached.");
  try {
    const result = await repairProgram(librarySpec, sent);
    if (result?.status !== "fixed") spendFromTestBudget(-price);
    const fixed = result?.content ? programIn(result.content) || result.content : null;
    const { program, problems } = fixed ? await checkModule(fixed, checks) : { program: null, problems: [] };
    const data = statementsOf(right).filter(({ text }) => isData(text));
    const now = new Map(statementsOf(fixed ?? "").map(({ name, text }) => [name, text]));
    const kept = data.filter(({ name, text }) => now.get(name) === text).length;
    const changes = fixed ? changedStatements(right, fixed) : null;
    const differ = changes
      ? [...changes.changed, ...changes.gone.map((name) => `${name} lost`), ...changes.added.map((name) => `${name} added`)]
      : ["-"];
    const passes = program ? "yes" : `no: ${[...new Set(problems.map((each) => each.code))].join(", ")}`;
    console.log(`| ${fault} | ${result?.status} | ${passes} | ${kept}/${data.length} | ${differ.join(", ") || "none"} |`);
    writeFileSync(`${folder}/${index}.json`, JSON.stringify({ fault, right, sent, result, problems }, null, 2));
  } catch (error) {
    console.log(`| ${fault} | error: ${(error as Error).message.slice(0, 120)} | - | - | - |`);
  }
}
console.log(`\nSpent $${(testSpent() - before).toFixed(2)} now, $${testSpent().toFixed(2)} in all. Details are in ${folder}`);
