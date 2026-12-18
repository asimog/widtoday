import { readFileSync, readdirSync } from "node:fs";
import { generateSystemPrompt } from "@openuidev/lang-core";
import { describe, expect, it } from "vitest";
import { systemPrompt } from "@/agent/prompt";
import { contradictionsIn, NEVER_IN_PROMPT } from "@/agent/prompt/clean";
import { EXPERIENCES, experienceExamples, experiencePrompt } from "@/agent/prompt/experience";
import { recipes } from "@/agent/recipes";
import { toolWork } from "@/agent/tools";
import { features } from "@/config/features";
import { checkProgram } from "@/server/programs/check";
import { specs } from "@/server/programs/libraries";
import { LIFE_IDS } from "@/shared/life";

/*
 * The prompt is generated from the library and the tools, then cleaned. These hold that OpenUI's
 * general lines that contradict WidToday never reach the model, whatever version of OpenUI is installed.
 */

const everyDomain = new Set(features.map((feature) => feature.id));
const screenTools = toolWork.filter(({ tool }) => tool.usedBy === "screen").map(({ tool }) => tool);
const prompts: [string, string][] = [
  ["module", systemPrompt(screenTools, everyDomain)],
  ["module with no tools", systemPrompt([], everyDomain)],
  ...LIFE_IDS.map((id): [string, string] => [id, systemPrompt(screenTools, everyDomain, undefined, id)]),
  ...EXPERIENCES.map((id): [string, string] => [id, experiencePrompt(id)]),
];

describe("the prompt", () => {
  it.each(prompts)("for %s has none of OpenUI's contradicting lines", (_, prompt) => {
    expect(contradictionsIn(prompt)).toEqual([]);
  });

  it("still needs cleaning: OpenUI's own text has the lines we take out", () => {
    // If this fails, OpenUI changed its text: check the cleaner still finds every section.
    const raw = generateSystemPrompt({ library: specs.module, promptOptions: { tools: ["list_items"], toolCalls: true, bindings: true, inlineMode: false } });
    expect(NEVER_IN_PROMPT.filter((phrase) => raw.includes(phrase)).length).toBeGreaterThan(3);
  });

  it.each(prompts.filter(([name]) => !EXPERIENCES.includes(name as never)))("for %s puts the contract in its opening lines", (_, prompt) => {
    const opening = prompt.slice(0, 2000);
    expect(opening).toContain("THE CONTRACT");
    expect(opening).toMatch(/exactly one ```openui-lang block and nothing else/);
    expect(opening).toMatch(/at least one meaningful action/);
    expect(opening).toMatch(/starting values are always empty/);
    expect(opening).toMatch(/Share nothing/);
  });

  it("never has inline mode on", () => {
    for (const [, prompt] of prompts) expect(prompt).not.toMatch(/respond with plain text|Text outside fences is shown as chat/i);
  });
});

describe("sample family names", () => {
  // Words a family uses for each other in every home. They are roles, not the sample family's names.
  const KINSHIP = new Set(["Grandpa", "Grandma", "Mum", "Dad", "Nani", "Dada"]);
  const names = [...new Set(readdirSync("mock").filter((file) => /\.(ts|mjs)$/.test(file)).flatMap((file) => [...readFileSync(`mock/${file}`, "utf8").matchAll(/name: "([A-Z][a-z]+)"/g)].map((found) => found[1]!)))].filter((name) => !KINSHIP.has(name));

  it("finds the sample family's names to look for", () => {
    expect(names).toEqual(expect.arrayContaining(["Emma", "Raj", "Aarav"]));
  });

  it.each(prompts)("never appear in the prompt for %s", (_, prompt) => {
    for (const name of names) expect(prompt, name).not.toMatch(new RegExp(`\\b${name}\\b`));
  });
});

describe("examples", () => {
  it("cover each everyday domain the plan names, all loading through a Query", () => {
    for (const domain of ["expenses", "information", "events", "medicines", "lists", "tasks", "trackers"]) {
      expect(recipes.some((recipe) => recipe.feature === domain), domain).toBe(true);
    }
    for (const recipe of recipes.filter((each) => each.feature !== null)) expect(recipe.program, recipe.name).toMatch(/Query\(/);
  });

  it.each(EXPERIENCES)("%s has more than one example, each of a different shape, and each passes the checker", async (id) => {
    const examples = experienceExamples(id);
    expect(examples.length).toBeGreaterThan(1);
    expect(new Set(examples.map((each) => each.split("\n").length)).size + new Set(examples.map((each) => each.slice(0, 40))).size).toBeGreaterThan(2);
    for (const example of examples) {
      const { problems } = await checkProgram(example, { tools: [], mayUse: async () => true, trackerFields: new Map(), hiddenWords: [] }, id);
      expect(problems, example.slice(0, 60)).toEqual([]);
    }
  });
});
