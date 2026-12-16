import { MockLanguageModelV4, simulateReadableStream } from "ai/test";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { ask, type Trace } from "@/agent/run";
import { aiUse, jobs } from "@/server/jobs/tables";
import type { ChosenModel } from "@/server/platform/models";
import { decide, waitingForYes } from "@/server/permissions/approvals";
import { setFeature } from "@/server/permissions/settings";
import { myModules, openModule } from "@/server/programs";
import { itemsOfList, myLists } from "@/server/records/lists";
import type { AskEvent } from "@/shared/programs";
import { freshHome, type TestHome } from "./home";

/*
 * These use a scripted model, so they test our own steps around the AI and nothing about how well
 * an AI writes. That is measured with the real one, in scripts/ai-proof.ts.
 */

let home: TestHome;
beforeAll(async () => {
  vi.stubEnv("AI_MONTHLY_SPEND_LIMIT", "1");
  home = await freshHome();
});
afterAll(async () => {
  vi.unstubAllEnvs();
  await home.connection.close();
});

const usage = {
  inputTokens: { total: 1000, noCache: 1000, cacheRead: 0, cacheWrite: 0 },
  outputTokens: { total: 100, text: 100, reasoning: 0 },
};
type Step = { text: string } | { tool: string; input: (prompt: string) => object };

/** A model that says these things, one for each step. `{{id}}` becomes the id the last tool returned. */
function scripted(steps: Step[], price = { input: 1, cached: 1, output: 1 }): ChosenModel {
  let at = 0;
  const model = new MockLanguageModelV4({
    doStream: async ({ prompt }) => {
      const step = steps[at++]!;
      const seen = JSON.stringify(prompt);
      const id = /\\?"id\\?":\\?"([0-9a-f-]{36})\\?"(?!.*tool-result)/.exec(seen.slice(seen.lastIndexOf("tool-result")))?.[1] ?? "";
      const body =
        "text" in step
          ? [
              { type: "text-start" as const, id: "t" },
              ...(step.text.replaceAll("{{id}}", id).match(/[\s\S]{1,40}/g) ?? []).map((delta) => ({ type: "text-delta" as const, id: "t", delta })),
              { type: "text-end" as const, id: "t" },
            ]
          : [{ type: "tool-call" as const, toolCallId: `call-${at}`, toolName: step.tool, input: JSON.stringify(step.input(seen)) }];
      return {
        stream: simulateReadableStream({
          chunks: [
            { type: "stream-start" as const, warnings: [] },
            ...body,
            { type: "finish" as const, usage, finishReason: { unified: "text" in step ? ("stop" as const) : ("tool-calls" as const), raw: undefined } },
          ],
        }),
      };
    },
  });
  return { id: "scripted", model, price };
}

const PROGRAM = `root = Panel("Groceries", [box, addBtn, rows])
$new = ""
$id = ""
items = Query("list_items", {list: "{{id}}"}, {rows: []})
add = Mutation("add_item", {list: "{{id}}", name: $new})
tick = Mutation("toggle_item", {id: $id})
box = TextBox("Add an item", $new)
addBtn = Button("Add", Action([@Run(add), @Run(items), @Reset($new)]))
rows = @Each(items.rows, "i", CheckItem(i.name, i.done, Action([@Set($id, i.id), @Run(tick), @Run(items)])))`;
const block = (program: string) => `Here you go!\n\`\`\`openui-lang\n${program}\n\`\`\`\nEnjoy.`;
const makeList = (): Step => ({
  tool: "create_list",
  input: () => ({ name: "Groceries", share_with: [{ person: home.id("Father"), can: "add" }] }),
});

async function run(model: ChosenModel, request: string, moduleId?: string) {
  const events: AskEvent[] = [];
  let trace: Trace | undefined;
  const saved = await ask(home.mother, { request, moduleId }, { model, send: (event) => events.push(event), onTrace: (each) => (trace = each) });
  return { saved, events, trace: trace! };
}

describe("a request", () => {
  it("makes the list, then a module shared with the same person, and never sends the words around it", async () => {
    const { saved, events } = await run(scripted([makeList(), { text: block(PROGRAM) }]), "A grocery list I share with Father");
    expect(saved).toMatchObject({ title: "Groceries", version: 1 });
    expect(await openModule(home.father, { id: saved!.id })).toMatchObject({ mayChange: true });
    const [list] = await myLists(home.father, {});
    expect(saved!.source).toContain(list!.id);
    expect(events.map((event) => event.type)).toEqual(expect.arrayContaining(["job", "state", "preview", "saved"]));
    expect(JSON.stringify(events)).not.toMatch(/Here you go|Enjoy/);

    const change = scripted([{ text: block('root = Panel("Groceries", [left, box, addBtn, rows])\nleft = Stat("Left", @Count(@Filter(items.rows, "done", "==", false)))') }]);
    const changed = await run(change, "Add a box showing how many are left", saved!.id);
    expect(changed.saved).toMatchObject({ id: saved!.id, version: 2 });
    for (const line of saved!.source.split("\n").slice(1)) expect(changed.saved!.source).toContain(line);
    expect(await itemsOfList(home.mother, { list: list!.id })).toEqual([]);
  });

  it.each([
    ["only words", "You have no groceries."],
    ["a broken program, with no repair set up", block(PROGRAM.replace("TextBox(", "FancyBox("))],
    ["a tool that isn't offered", block(PROGRAM.replace("toggle_item", "read_will"))],
  ])("that gets %s saves nothing and clears up the list it made", async (_, text) => {
    const modules = await myModules(home.mother, {});
    const lists = await myLists(home.mother, {});
    const { saved, events } = await run(scripted([makeList(), { text }]), "Another list");
    expect(saved).toBeNull();
    expect(events.at(-1)).toMatchObject({ type: "failed", message: expect.stringContaining("Nothing you already had has changed") });
    expect(await myModules(home.mother, {})).toEqual(modules);
    expect(await myLists(home.mother, {})).toEqual(lists);
  });

  it("that would break a module leaves the old version in place", async () => {
    const [module_] = await myModules(home.mother, {});
    const before = await openModule(home.mother, { id: module_!.id });
    const { saved } = await run(scripted([{ text: block('rows = @Each(items.rows, "i", Text(i.price))') }]), "Show prices", before.id);
    expect(saved).toBeNull();
    expect(await openModule(home.mother, { id: before.id })).toEqual(before);
  });

  it("can't change a module that isn't shared with the person asking", async () => {
    const [module_] = await myModules(home.mother, {});
    await expect(ask(home.son, { request: "Make it blue", moduleId: module_!.id }, { model: scripted([]) })).rejects.toThrow("not_found");
  });

  it("waits for a yes before the AI is called, while making modules is set to ask", async () => {
    const son = { person: home.id("Son"), feature: "modules" };
    await setFeature(home.mother, { ...son, answer: "ask" });
    const request = "A saving game plan";
    const program = 'root = Panel("Saving", [slider])\n$a = 1\nslider = Slider("Coins", $a, 0, 10)';
    const attempt = async (model: ChosenModel) => {
      const events: AskEvent[] = [];
      const saved = await ask(home.son, { request }, { model, send: (event) => events.push(event) });
      return { saved, types: events.map((event) => event.type) };
    };
    const unused = scripted([{ text: "never" }]);
    expect(await attempt(unused)).toEqual({ saved: null, types: ["asked"] });
    expect((unused.model as MockLanguageModelV4).doStreamCalls).toHaveLength(0);

    const [waiting] = await waitingForYes(home.mother, {});
    expect(waiting).toMatchObject({ who: "Son", request });
    await decide(home.mother, { id: waiting!.id, decision: "once" });
    // The first try fails, so the yes is kept for the next one.
    expect((await attempt(scripted([{ text: "Sorry, no." }]))).saved).toBeNull();
    const { saved } = await attempt(scripted([{ text: block(program) }]));
    expect(saved).toMatchObject({ title: "Saving" });
    expect((await attempt(scripted([]))).types).toEqual(["asked"]);

    // Changing what he already has doesn't need another yes.
    const change = scripted([{ text: block('slider = Slider("Coins", $a, 0, 20)') }]);
    expect(await ask(home.son, { request: "Go up to 20", moduleId: saved!.id }, { model: change })).toMatchObject({ version: 2 });
    await setFeature(home.mother, { ...son, answer: null });
  });

  it("is refused before the AI is called when it could pass the spending limit", async () => {
    const dear = scripted([{ text: "never" }], { input: 1000, cached: 1000, output: 1000 });
    const { saved, events } = await run(dear, "A list");
    expect(saved).toBeNull();
    expect(events.at(-1)).toMatchObject({ message: expect.stringContaining("spending limit") });
    expect((dear.model as MockLanguageModelV4).doStreamCalls).toHaveLength(0);
  });

  it("records what it cost and how it went, without the family's words", async () => {
    const used = await home.connection.db.select().from(aiUse);
    expect(used.every((row) => row.finished && row.dollars > 0 && row.dollars < 0.01)).toBe(true);
    expect(JSON.stringify(used)).not.toMatch(/groceries|father|prices/i);
    const states = (await home.connection.db.select().from(jobs)).map((job) => job.state);
    expect(new Set(states)).toEqual(new Set(["saved", "failed"]));
  });
});
