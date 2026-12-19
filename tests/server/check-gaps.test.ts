import { describe, expect, it } from "vitest";
import { EXAMPLE_LIST } from "@/agent/recipes";
import { toolWork } from "@/agent/tools";
import { checkModule, checkProgram } from "@/server/programs/check";

/*
 * OpenUI's parser checks plain component calls, but not everything inside a condition, a repeat or a
 * function. These faults would show as a blank space, so our own checker has to find them.
 */
const checks = {
  tools: toolWork.map(({ tool }) => tool).filter((tool) => tool.usedBy === "screen"),
  mayUse: async () => true,
  trackerFields: new Map<string, string[]>(),
  hiddenWords: [],
};
const program = (last: string) => `root = Panel("Groceries", [box, part])
$new = ""
items = Query("list_items", {list: "${EXAMPLE_LIST}"}, {rows: []})
box = TextBox("Find", $new)
part = ${last}`;

it.each([
  ["a query inside a function", `Stat("How many", @Count(Query("list_items", {list: "${EXAMPLE_LIST}"}, {rows: []}).rows))`],
  ["an unknown component in a condition", `$new == "" ? FancyText("Hello") : null`],
  ["an unknown component in a repeat", `@Each(items.rows, "i", FancyRow(i.name))`],
  ["a missing value in a repeat", `@Each(items.rows, "i", CheckItem(i.name, i.done))`],
  ["too many values in a repeat", `@Each(items.rows, "i", Text(i.name, "good", "extra"))`],
  ["a wrong word in a condition", `$new == "" ? Text("Hello", "excellent") : null`],
  ["a wrong word chosen by a condition", `Text("Hello", $new == "" ? "excellent" : "bad")`],
  ["an unknown function in a repeat", `@Each(items.rows, "i", Text(@Shout(i.name)))`],
  ["an undefined name in a repeat", `@Each(items.rows, "i", Text(j.name))`],
  ["an undefined name in an action", `Button("Add", Action([@Run(add), @Run(items)]))`],
  ["something that isn't an action", `Button("Add", "add")`],
  ["a typed box that isn't joined to a $variable", `TextBox("Name", "Nora")`],
])("finds %s", async (_, last) => {
  const { program: passed, problems } = await checkModule(program(last), checks);
  expect(passed, "It passed every check.").toBeNull();
  expect(problems.length).toBeGreaterThan(0);
});

it.each([
  ["a repeat inside a condition", `@Count(items.rows) > 0 ? @Each(items.rows, "i", Text(i.name, i.done ? "good" : "normal")) : null`],
  ["an action kept in its own statement", `Button("Again", again)\nagain = Action([@Run(items), @Reset($new)])`],
  ["a word chosen by a condition", `Text("Hello", $new == "" ? "good" : "bad")`],
])("allows %s", async (_, last) => {
  expect((await checkModule(program(last), checks)).problems).toEqual([]);
});

describe("a word a drawing doesn't know", () => {
  const page = (person: string) => `root = SketchbookStory("Hi", [a])\na = BookPage("scared, \\"scared\\"", s)\ns = Scene("jungle", "day", [${person}], "x")`;
  it("is accepted and drawn as the closest one, and the words of the story are left alone", async () => {
    const source = page('Person("scared", "kid", "left", "run", "scared")');
    const { problems } = await checkProgram(source, checks, "book");
    // The drawing normalises child, stand and worried while it draws, so the screen is never refused.
    expect(problems).toEqual([]);
    expect(source).toContain('Person("scared", "kid", "left", "run", "scared")');
    expect(source).toContain('BookPage("scared, ');
  });
  it("is drawn as a park when the place is unknown", async () => {
    const odd = page('Person("Al", "adult", "left", "stand", "calm")').replace("jungle", "volcano factory");
    expect((await checkProgram(odd, checks, "book")).problems).toEqual([]);
  });
});
