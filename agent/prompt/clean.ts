/**
 * OpenUI writes a general prompt for any app. A few of its lines contradict WidToday's contract, or
 * name components WidToday doesn't have. This rewrites them right after `generateSystemPrompt`, by
 * section, so the prompt never tells the model two things. A test fails if any of them come back.
 */

/** Phrases that must never reach the model. Each one contradicts the contract or names something we don't register. */
export const NEVER_IN_PROMPT = [
  "text only",
  "Text-only",
  "Inline Mode",
  "condensed Query defaults",
  "realistic mock data",
  "best represent the content",
  "FIRST: Call the most relevant tool",
  "Select(",
  "FormControl(",
  "Input(",
  "Form(",
  "TextContent(",
  "@OpenUrl",
  "refreshInterval",
  "Buttons without an action",
];

const QUERY = `## Query — Live Data Fetching

Loads records from a tool listed above. The screen shows them as soon as they arrive, and loads them again after a save.

\`\`\`
items = Query("tool_name", {arg1: value, arg2: $binding}, {rows: []})
\`\`\`

- First arg: tool name (string)
- Second arg: arguments object (may reference $bindings — loads again automatically on change)
- Third arg: starting values. Always empty: \`{rows: []}\`, with "" for words, 0 for numbers and false for yes or no. Never write a record here, real or made up: a failed load keeps them.
- Use dot access on results: items.rows, items.rows.name (every row's name)
- Query results use regular identifiers: \`items = Query(...)\`, NOT \`$items = Query(...)\`
- Load again by hand: \`Button("Refresh", Action([@Run(items)]), "quiet")\``;

const FILTERS = `## Choosing what to see

To let the person choose what a screen shows:
1. Declare a $variable with a starting choice: \`$days = "next_7_days"\`
2. Bind it to a Choice: \`Choice("Show", $days, ["This week", "This month"], ["next_7_days", "next_30_days"])\`
3. Pass $days in the Query's arguments: \`Query("tool", {period: $days}, {rows: []})\`
4. When the person chooses, $days changes and the Query loads again by itself

If a choice is on screen, EVERY Query it is about MUST use that $variable in its arguments.

Rules for $variables:
- $variables hold simple values (words, numbers, true or false), NOT lists or objects
- A $variable is changed by binding it to a TextBox, Choice, Switch, Slider, Rating or DatePicker, or by @Set
- If you use \`$foo\` without declaring it, it starts as null. Declare it to give it a starting value: \`$days = "next_7_days"\``;

const DATA = `## Data Workflow

1. Use Query() to show records. NEVER write a tool's results, or any record, as literal words, numbers, lists or objects.
2. Use Mutation() to save, triggered by a press through @Run(mutationRef).
3. A Query's starting values are always empty. The screen fills itself from the tool.
4. Use @-prefixed builtins (@Count, @Filter, @Sort, @Sum) on Query results for counts and totals — the screen works them out again on every load.
5. Written lists are ONLY for fixed words, such as the choices of a Choice or labels.
6. To learn what the records look like before you write, you may call a read_ tool yourself. Use what it returns only to choose fields and ids. Never write a row's contents into the program.

WRONG — records written into the program:
\`\`\`
openCount = 2
item1 = Item("first item title")
item2 = Item("second item title")
chart = BarChart("Spent", ["A", "B"], [12, 8])
\`\`\`

RIGHT — loaded with Query(), saved with Mutation(), worked out with @builtins:
\`\`\`
data = Query("tool_name", {}, {rows: []})
openCount = @Count(@Filter(data.rows, "done", "==", false))
list = @Each(data.rows, "row", Item(row.name, row.day))
create = Mutation("add_tool", {name: $name})
addBtn = Button("Add", Action([@Run(create), @Run(data), @Reset($name)]))
\`\`\``;

const TOOLS_RULE =
  "CRITICAL: Use ONLY the tools listed above in Query() and Mutation() calls. Do NOT invent or guess tool names. If the request needs something no tool keeps, make a screen with a $variable and a control for it, or call a create_ tool first. Never write made-up records.";

/** Splits the prompt at its `## ` headings, keeping each heading with what follows it. */
function sections(prompt: string): string[] {
  return prompt.split(/\n(?=## )/);
}

function rewrite(section: string): string | null {
  const heading = section.slice(0, section.indexOf("\n") < 0 ? undefined : section.indexOf("\n")).trim();
  if (heading.startsWith("## Query —")) return QUERY;
  if (heading === "## Interactive Filters") return FILTERS;
  if (heading === "## Forms") return null;
  if (heading === "## Data Workflow") return DATA;
  if (heading === "## Inline Mode") return null;
  if (heading.startsWith("## Mutation —")) return section.replace(/TextContent\(/g, "Text(");
  if (heading.startsWith("## Action —")) {
    return section
      .replace(/, e\.g\. Button\("Read", Action\(\[@OpenUrl\([^)]*\), @ToAssistant\([^)]*\)\]\)\)/, ', e.g. Button("Save", Action([@Run(save), @Run(items)]))')
      .replace(/\nButtons without an action[^\n]*/, "")
      .replace(/\n- @OpenUrl[^\n]*/, "")
      .replace(/\n\nExample — simple nav:\n```\n[^`]*```/, "");
  }
  if (heading === "## Important Rules") return section.replace(/\n- Choose components that best represent the content[^\n]*/, "\n- Use the fewest components that do what was asked. A chart, a table or a count only when the request asks for one.");
  if (heading === "## Component Signatures") return section.replace(/(available steps \([^)]*?)@OpenUrl, /, "$1");
  if (heading === "## Available Tools") return section.replace(/CRITICAL: Use ONLY the tools listed above[^\n]*/, TOOLS_RULE);
  return section;
}

/** The prompt with OpenUI's general lines made true for WidToday. */
export function cleanPrompt(prompt: string): string {
  return sections(prompt)
    .map(rewrite)
    .filter((each): each is string => each !== null)
    .join("\n");
}

/** Phrases still in a prompt that must never be there. Empty when it is clean. */
export const contradictionsIn = (prompt: string) => NEVER_IN_PROMPT.filter((phrase) => prompt.includes(phrase));
