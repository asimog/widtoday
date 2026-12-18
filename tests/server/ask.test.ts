import { APICallError } from "ai";
import { MockLanguageModelV4, simulateReadableStream } from "ai/test";
import { desc } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { ask, type Trace } from "@/agent/run";
import { cancelJob, readJob, unfinishedJob } from "@/server/jobs";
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
type Meaning = Partial<{ kind: string; modules: string[]; sure: boolean; features: string[]; people: object[] }>;

/** A model that says these things, one for each step. `{{id}}` becomes the id the last tool returned. */
function scripted(
  steps: Step[],
  price = { input: 1, cached: 1, output: 1 },
  meaning: Meaning = {},
  again: string | Step[] = "Sorry.",
): ChosenModel {
  let at = 0;
  let retryAt = 0;
  const pickId = (seen: string) =>
    /\\?"id\\?":\\?"([0-9a-f-]{36})\\?"(?!.*tool-result)/.exec(seen.slice(seen.lastIndexOf("tool-result")))?.[1] ?? "";
  const model = new MockLanguageModelV4({
    doGenerate: async ({ tools, prompt }) => {
      const deciding = tools?.some((tool) => tool.name === "decide");
      const decided = { kind: "make", modules: [], sure: true, features: [], people: [], ...meaning };
      if (deciding) {
        return {
          content: [{ type: "tool-call" as const, toolCallId: "decide", toolName: "decide", input: JSON.stringify(decided) }],
          finishReason: { unified: "tool-calls" as const, raw: undefined },
          usage,
          warnings: [],
        };
      }
      const next = Array.isArray(again) ? (again[retryAt++] ?? { text: "Sorry." }) : { text: again };
      const seen = JSON.stringify(prompt);
      const id = pickId(seen);
      return {
        content:
          "text" in next
            ? [{ type: "text" as const, text: next.text.replaceAll("{{id}}", id) }]
            : [{ type: "tool-call" as const, toolCallId: `retry-${retryAt}`, toolName: next.tool, input: JSON.stringify(next.input(seen)) }],
        finishReason: { unified: "text" in next ? ("stop" as const) : ("tool-calls" as const), raw: undefined },
        usage,
        warnings: [],
      };
    },
    doStream: async ({ prompt }) => {
      const step = steps[at++]!;
      const seen = JSON.stringify(prompt);
      const id = pickId(seen);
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
    expect(await openModule(home.father, { id: saved!.id })).toMatchObject({ mayChange: false });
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

  it("that fails our checks is tried once more with the reasons, and says so", async () => {
    const { saved, events, trace } = await run(
      scripted([{ text: block('root = Panel("Try", [s, b])\n$a = 1\ns = Slider("Coins", 5, 0, 10)\nb = Button("Start again", @Reset($a))') }], undefined, {}, block('root = Panel("Try", [s, b])\n$a = 1\ns = Slider("Coins", $a, 0, 10)\nb = Button("Start again", @Reset($a))')),
      "Something to try",
    );
    expect(saved).toMatchObject({ title: "Try" });
    expect(trace).toMatchObject({ secondTry: true, firstProblems: [{ code: "wrong-value" }], finalProblems: [] });
    expect(events).toContainEqual({ type: "note", message: expect.stringContaining(`Slider's "value" must be a $variable`) });
  });

  it("that fails twice gives the exact reasons", async () => {
    const bad = block('root = Panel("Try", [s])\ns = Slider("Coins", 5, 0, 10)');
    const { saved, events } = await run(scripted([{ text: bad }], undefined, {}, bad), "Something to try");
    expect(saved).toBeNull();
    const last = events.at(-1) as Extract<AskEvent, { type: "failed" }>;
    expect(last.details).toEqual([expect.stringContaining("The first try didn't pass"), expect.stringContaining("The second try didn't pass either")]);
  });

  it.each([
    [429, { "retry-after": "40" }, /limiting how much we can ask.*Try again in 40 seconds/, /error 429/],
    [429, {}, /Try again in a minute/, /error 429/],
    [401, {}, /didn't accept WidToday's key/, /error 401/],
    [402, {}, /run out of credit/, /error 402/],
    [503, {}, /isn't working right now/, /error 503/],
  ])("says plainly when the AI service answers with %i", async (statusCode, responseHeaders, words, detail) => {
    const broken = scripted([]);
    const fail = async () => {
      throw new APICallError({ message: "no", url: "https://ai.example", requestBodyValues: {}, statusCode, responseHeaders: responseHeaders as Record<string, string>, isRetryable: false });
    };
    Object.assign(broken.model, { doGenerate: fail, doStream: fail });
    const { saved, events } = await run(broken, "A list of films");
    expect(saved).toBeNull();
    expect(events.at(-1)).toMatchObject({ type: "failed", message: expect.stringMatching(words), details: expect.arrayContaining([expect.stringMatching(detail)]) });
    const [job] = await home.connection.db.select().from(jobs).orderBy(desc(jobs.createdAt)).limit(1);
    expect(job).toMatchObject({ state: "failed", message: expect.stringMatching(words), details: expect.arrayContaining([expect.stringMatching(detail)]) });
  });

  it("can be stopped from another device, and nothing is saved", async () => {
    const slow = scripted([]);
    Object.assign(slow.model, {
      doStream: ({ abortSignal }: { abortSignal?: AbortSignal }) =>
        new Promise((_, reject) => abortSignal?.addEventListener("abort", () => reject(new DOMException("stopped", "AbortError")))),
    });
    const before = await myModules(home.mother, {});
    const events: AskEvent[] = [];
    const work = ask(home.mother, { request: "Something slow" }, { model: slow, send: (event) => events.push(event) });
    await vi.waitFor(() => expect(events.some((event) => event.type === "job")).toBe(true));
    const { id } = events[0] as { id: string };
    expect(await unfinishedJob(home.mother, {})).toMatchObject({ id });
    await expect(cancelJob(home.son, { id })).rejects.toThrow("not_found");
    await cancelJob(home.mother, { id });
    expect(await work).toBeNull();
    expect(events.at(-1)).toMatchObject({ type: "failed", message: "Stopped. Nothing has changed." });
    expect(await readJob(home.mother, { id })).toMatchObject({ state: "cancelled" });
    expect(await unfinishedJob(home.mother, {})).toBeNull();
    expect(await myModules(home.mother, {})).toEqual(before);
  });

  it("offers what they already have before making another, and shows both when unsure", async () => {
    const [first] = await myModules(home.mother, {});
    const similar = await run(scripted([], undefined, { modules: [first!.id] }), "A grocery list");
    expect(similar.events.at(-1)).toMatchObject({ type: "choose", options: [{ label: first!.title, moduleId: first!.id, open: true }, { moduleId: null }] });
    const opened = await run(scripted([], undefined, { kind: "open", modules: [first!.id] }), "Show me the groceries");
    expect(opened.events.at(-1)).toEqual({ type: "open", moduleId: first!.id });
    // An id that isn't theirs is dropped, so it is never offered or mentioned.
    const unknown = await run(scripted([{ text: "Sorry." }], undefined, { kind: "open", modules: [crypto.randomUUID()] }), "Show me the other one");
    expect(unknown.events.map((event) => event.type)).not.toContain("open");
  });

  it("shares what they point at, with only the people named", async () => {
    const [first] = await myModules(home.mother, {});
    const people = [{ person: home.id("Grandfather"), can: "see" }, { person: crypto.randomUUID(), can: "change" }];
    const { events } = await run(scripted([], undefined, { kind: "share", modules: [first!.id], people }), "Share this with Grandfather", first!.id);
    expect(events.at(-1)).toMatchObject({ type: "shared", message: expect.stringContaining("Grandfather can use") });
    expect(await openModule(home.grandfather, { id: first!.id })).toMatchObject({ mayChange: false });
  });

  it("that would break a module leaves the old version in place", async () => {
    const module_ = (await myModules(home.mother, {})).find((each) => each.title === "Groceries");
    const before = await openModule(home.mother, { id: module_!.id });
    const { saved } = await run(scripted([{ text: block('rows = @Each(items.rows, "i", Text(i.price))') }]), "Show prices", before.id);
    expect(saved).toBeNull();
    expect(await openModule(home.mother, { id: before.id })).toEqual(before);
  });

  it("never says it worked when nothing changed", async () => {
    const module_ = (await myModules(home.mother, {})).find((each) => each.title === "Groceries");
    const before = await openModule(home.mother, { id: module_!.id });
    const same = block(before.source.split("\n")[0]!);
    const { saved, events } = await run(scripted([{ text: same }], undefined, {}, same), "Make it nicer", before.id);
    expect(saved).toBeNull();
    expect(events.at(-1)).toMatchObject({ type: "failed", details: expect.arrayContaining([expect.stringContaining("changed nothing")]) });
    expect(await openModule(home.mother, { id: before.id })).toEqual(before);
  });

  it("can't change a module that isn't shared with the person asking", async () => {
    const module_ = (await myModules(home.mother, {})).find((each) => each.title === "Groceries");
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

  it("allows setup tools on retry when try 1 called none, still enforces AskFirst, and checks new tracker fields", async () => {
    const trackerPerm = { person: home.id("Son"), feature: "trackers" };
    await setFeature(home.mother, { ...trackerPerm, answer: "ask" });
    const badProgram = block(
      'root = Panel("Books", [box, add])\n$b = ""\nsave = Mutation("create_tracker", {book: $b})\nbox = TextBox("Book", $b)\nadd = Button("Add", Action([@Run(save)]))',
    );
    const createStep: Step = {
      tool: "create_tracker",
      input: () => ({ name: "Reading log", fields: [{ key: "book", label: "Book", type: "text" }] }),
    };
    const goodProgram = block(
      'root = Panel("Reading", [rows, box, add])\n$b = ""\nentries = Query("tracker_entries", {tracker: "{{id}}"}, {rows: []})\nsave = Mutation("add_tracker_entry", {tracker: "{{id}}", values: {book: $b}})\nrows = @Each(entries.rows, "e", Text(e.book))\nbox = TextBox("Book", $b)\nadd = Button("Add", Action([@Run(save), @Run(entries), @Reset($b)]))',
    );

    // Try 1 writes Mutation("create_tracker") instead of calling the tool; retry must allow create_tracker and trigger AskFirst.
    const events: AskEvent[] = [];
    const firstModel = scripted([{ text: badProgram }], undefined, { features: ["trackers"] }, [createStep, { text: goodProgram }]);
    let firstTrace: Trace | undefined;
    const refused = await ask(
      home.son,
      { request: "Track books I read" },
      { model: firstModel, send: (event) => events.push(event), onTrace: (trace) => (firstTrace = trace) },
    );
    expect(refused).toBeNull();
    expect(events.at(-1)?.type).toBe("asked");
    expect(firstTrace?.firstProblems[0]).toMatchObject({ code: "no-such-tool", message: expect.stringContaining("AI tool you must call before writing the program") });
    expect((firstModel.model as MockLanguageModelV4).doGenerateCalls[1]?.toolChoice).toEqual({
      type: "tool",
      toolName: "create_tracker",
    });

    // Once approved, retry can call create_tracker and save the screen with fresh trackerFields validation.
    const waiting = (await waitingForYes(home.mother, {})).find((each) => each.request === "Track books I read");
    expect(waiting).toMatchObject({ who: "Son", what: expect.stringContaining("Reading log"), request: "Track books I read" });
    await decide(home.mother, { id: waiting!.id, decision: "once" });
    const approvedModel = scripted([{ text: badProgram }], undefined, { features: ["trackers"] }, [createStep, { text: goodProgram }]);
    const saved = await ask(home.son, { request: "Track books I read" }, { model: approvedModel });
    expect(saved).toMatchObject({ title: "Reading" });
    await setFeature(home.mother, { ...trackerPerm, answer: null });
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
    expect(used.every((row) => row.finished && row.dollars >= 0 && row.dollars < 0.1)).toBe(true);
    expect(JSON.stringify(used)).not.toMatch(/groceries|father|prices/i);
    const states = (await home.connection.db.select().from(jobs)).map((job) => job.state);
    expect(new Set(states)).toEqual(new Set(["saved", "failed", "cancelled"]));
  });
});
