import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createQueryManager, ToolNotFoundError } from "@openuidev/lang-core";
import { MockLanguageModelV4 } from "ai/test";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { gather } from "@/agent/context";
import { checksFor } from "@/agent/context";
import { ask } from "@/agent/run";
import { readyPages } from "@/agent/ready";
import { starters } from "@/agent/starters";
import { mayBeKept, readableByAI, readableFor, runAIRead, runTool, toolWork } from "@/agent/tools";
import { mcpClientFor, mcpToolList } from "@/agent/tools/mcp";
import { sendMessage, startGroup, makePost } from "@/server/family";
import { households } from "@/server/people/tables";
import { setConnection } from "@/server/platform/database";
import type { ChosenModel } from "@/server/platform/models";
import { allowedSite, pagesFrom } from "@/server/platform/search";
import { openModule, restoreVersion, saveModuleChange, saveNewModule } from "@/server/programs";
import { checkModule, statementsOf, type CheckedProgram, type CheckWith } from "@/server/programs/check";
import { programVersions } from "@/server/programs/tables";
import { creationActions } from "@/server/records/creations";
import { createList, itemsOfList } from "@/server/records/lists";
import { setChoice } from "@/server/safety";
import { refuseSampleBesideReal, SAMPLE_BESIDE_REAL } from "@/server/sample/apart";
import type { AskEvent } from "@/shared/programs";
import { freshHome, type TestHome } from "./home";

/*
 * The tests the OpenUI-first plan asks for, beside the ones that already held before it. Each says
 * which of the fourteen it proves. They use stand-ins for the AI, so they prove our own steps, never
 * what a real model writes; that is measured with the real one in tests/ai.
 */

let home: TestHome;
let checks: CheckWith;
let list: string;
beforeAll(async () => {
  vi.stubEnv("AI_MONTHLY_SPEND_LIMIT", "1");
  home = await freshHome();
  list = (await createList(home.mother, { name: "Groceries" })).id;
  checks = await checksFor(home.mother, (await gather(home.mother)).screenTools);
});
afterAll(async () => {
  vi.unstubAllEnvs();
  await home.connection.close();
});

const codes = async (source: string, more: Partial<CheckWith> = {}) => (await checkModule(source, { ...checks, ...more })).problems.map((each) => each.code);
const usage = { inputTokens: { total: 100, noCache: 100, cacheRead: 0, cacheWrite: 0 }, outputTokens: { total: 10, text: 10, reasoning: 0 } };

/** A model that sorts the request as "do", calls one tool, then says something of its own. */
function doer(call: { tool: string; input: () => object }, says: string): ChosenModel {
  let step = 0;
  const model = new MockLanguageModelV4({
    doGenerate: async ({ tools }) => {
      if (tools?.some((tool) => tool.name === "decide")) {
        const decided = { kind: "do", modules: [], sure: true, features: ["lists"], people: [] };
        return { content: [{ type: "tool-call" as const, toolCallId: "decide", toolName: "decide", input: JSON.stringify(decided) }], finishReason: { unified: "tool-calls" as const, raw: undefined }, usage, warnings: [] };
      }
      step++;
      if (step === 1) return { content: [{ type: "tool-call" as const, toolCallId: "one", toolName: call.tool, input: JSON.stringify(call.input()) }], finishReason: { unified: "tool-calls" as const, raw: undefined }, usage, warnings: [] };
      return { content: [{ type: "text" as const, text: says }], finishReason: { unified: "stop" as const, raw: undefined }, usage, warnings: [] };
    },
  });
  return { id: "scripted", model, price: { input: 1, cached: 1, output: 1 } };
}

describe("1. prose is never the answer", () => {
  it("answers a \"do\" request with the app's own card, built from what the tool did, with Undo", async () => {
    const events: AskEvent[] = [];
    await ask(home.mother, { request: "Add milk to the groceries" }, { model: doer({ tool: "add_item", input: () => ({ list, name: "Milk" }) }, "Done! I popped the milk on your list, happy shopping!"), send: (event) => events.push(event) });
    const did = events.find((event) => event.type === "did") as Extract<AskEvent, { type: "did" }>;
    expect(did.message).toBe("Added item “Milk”.");
    expect(JSON.stringify(events)).not.toMatch(/popped|happy shopping/);
    const [milk] = await itemsOfList(home.mother, { list });
    expect(did.undo).toEqual([{ tool: "remove_item", input: { id: milk!.id } }]);
    // Undo runs through the same screen tool, as the same person.
    await runTool(home.mother, "screen", did.undo![0]!.tool, did.undo![0]!.input);
    expect(await itemsOfList(home.mother, { list })).toEqual([]);
  });

  it("answers a refusal with the tool's own reason, never the AI's words", async () => {
    const events: AskEvent[] = [];
    await ask(home.mother, { request: "Add milk to that list" }, { model: doer({ tool: "add_item", input: () => ({ list: crypto.randomUUID(), name: "Milk" }) }, "CANNOT: the list is haunted"), send: (event) => events.push(event) });
    const failed = events.at(-1) as Extract<AskEvent, { type: "failed" }>;
    expect(failed.type).toBe("failed");
    expect(JSON.stringify(failed)).not.toMatch(/haunted/);
    expect(failed.details.length).toBeGreaterThan(0);
  });
});

describe("3. legacy is never accepted in a new program", () => {
  it("refuses a ready-made topic card unless the screen being changed already had it", async () => {
    const source = 'root = Panel("Rent", [bill, more])\nbill = BillCard("Rent", 22000, "1st", "Sam", null)\nmore = Button("More", @ToAssistant("More"))';
    expect(await codes(source)).toContain("legacy");
    expect(await codes(source, { kept: new Set(["BillCard"]) })).not.toContain("legacy");
  });
});

describe("4. invalid nesting is refused", () => {
  it.each([
    ["straight in", "Card([head, start])"],
    ["through a Row", "Card([head, Row([start])])"],
    ["through a Stack in a Row", "Card([head, Row([Stack([start])])])"],
  ])("refuses a part that draws its own card inside a Card, %s", async (_, card) => {
    const source = `root = Panel("One", [outer])\nouter = ${card}\nhead = Heading("A", null, "info")\nstart = StartCard("story", "Start a story")`;
    expect(await codes(source)).toContain("card-in-card");
  });

  it("lets the same part stand beside a Card", async () => {
    const source = `root = Panel("One", [both])\nboth = Stack([outer, start])\nouter = Card([head], @ToAssistant("Open it"))\nhead = Heading("A", null, "info")\nstart = StartCard("story", "Start a story")`;
    expect(await codes(source)).toEqual([]);
  });
});

describe("5. actions that aren't allowed can't run", () => {
  it("refuses a screen tool for a feature the person doesn't have", async () => {
    // A child starts without money.
    await expect(runTool(home.son, "screen", "add_money", { book: crypto.randomUUID(), kind: "spending", name: "Sweets", amount: 50 })).rejects.toThrow("not_found");
  });

  it("refuses a screen with nothing to press or change", async () => {
    expect(await codes('root = Panel("Hello", [s])\ns = Stat("Done", 3)')).toContain("no-action");
  });
});

describe("6 and 10. a missing tool or a failed load never shows made-up rows", () => {
  it("refuses filled starting values, real or made up", async () => {
    const filled = `root = Panel("Groceries", [rows, b])\nitems = Query("list_items", {list: "${list}"}, {rows: [{id: "x", name: "Milk from somewhere", done: false}]})\nrows = @Each(items.rows, "i", Text(i.name))\nb = Button("Again", @Run(items))`;
    expect(await codes(filled)).toContain("filled-start");
    expect(await codes(filled.replace(/\{rows: \[\{[^\]]*\}\]\}/, "{rows: []}"))).toEqual([]);
  });

  it("keeps a query's empty starting values when its tool is missing, and says it failed", async () => {
    // The screen was given other tools, but not this one. This is how OpenUI's Renderer calls a map of tools.
    const given: Record<string, (args: unknown) => Promise<unknown>> = { list_people: async () => ({ rows: [] }) };
    const manager = createQueryManager({
      callTool: async (name: string, args: unknown) => {
        if (!given[name]) throw new ToolNotFoundError(name, Object.keys(given));
        return given[name]!(args);
      },
    } as never);
    manager.activate();
    manager.evaluateQueries([{ statementId: "items", toolName: "list_items", args: {}, defaults: { rows: [] }, deps: [], complete: true }]);
    await new Promise((done) => setTimeout(done, 50));
    const snapshot = manager.getSnapshot();
    expect(snapshot.items).toEqual({ rows: [] });
    expect(snapshot.__openui_errors.map((error) => error.code)).toContain("tool-not-found");
    manager.dispose();
  });
});

describe("8. production can't reach the sample family", () => {
  it("refuses to start with the sample family from a database with a real home in it", async () => {
    const [first] = await home.connection.db.select().from(households);
    // The test home made into the sample's start: nothing real is left, so it may start.
    await home.connection.db.update(households).set({ sample: "start" }).where(eq(households.id, first!.id));
    await expect(refuseSampleBesideReal(home.connection.db, true)).resolves.toBeUndefined();
    // A real home beside it: refused.
    await home.connection.db.update(households).set({ sample: null });
    await expect(refuseSampleBesideReal(home.connection.db, true)).rejects.toThrow(SAMPLE_BESIDE_REAL);
    // With the setting off, nothing is checked.
    await expect(refuseSampleBesideReal(home.connection.db, false)).resolves.toBeUndefined();
  });

  it("never empties a folder the sample loader didn't make", () => {
    const folder = mkdtempSync(join(tmpdir(), "widtoday-real-"));
    const kept = join(folder, "my-home");
    mkdirSync(kept);
    writeFileSync(join(kept, "precious.txt"), "a real family");
    const run = spawnSync(process.execPath, ["--import", "tsx", "mock/family.ts", kept], { encoding: "utf8", timeout: 60_000 });
    expect(run.status).not.toBe(0);
    expect(`${run.stderr}${run.stdout}`).toMatch(/was not made by this loader/);
    expect(readdirSync(kept)).toEqual(["precious.txt"]);
    rmSync(folder, { recursive: true, force: true });
  });
});

describe("9. an empty home stays empty", () => {
  it("gives a new home's ready screens empty starting values, and their loads find nothing", async () => {
    const fresh = await freshHome();
    try {
      const mine = await gather(fresh.mother);
      const theirChecks = await checksFor(fresh.mother, mine.screenTools);
      const record = (await createList(fresh.mother, { name: "Empty" })).id;
      for (const each of starters) {
        const source = each.ready(record);
        const { problems } = await checkModule(source, { ...theirChecks, mayUse: async () => true });
        expect(problems, each.name).toEqual([]);
        for (const { node } of statementsOf(source)) {
          if (node.k !== "Comp" || node.name !== "Query" || node.args[0]?.k !== "Str") continue;
          const tool = mine.screenTools.find((one) => one.name === (node.args[0] as { v: string }).v);
          // Only reads that need no id of a record; the others read the empty record made above. The household's own people aren't records.
          if (!tool || tool.feature === "household" || Object.keys(tool.input.shape).some((key) => !tool.input.shape[key]!.safeParse(undefined).success)) continue;
          const { result } = await runTool(fresh.mother, "screen", tool.name, {});
          const rows = (result as { rows?: unknown[] }).rows;
          if (rows) expect(rows, `${each.name}: ${tool.name}`).toEqual([]);
        }
      }
    } finally {
      await fresh.connection.close();
      setConnection(home.connection);
    }
  });
});

describe("12. saved programs keep their place", () => {
  it("refuses to restore a version today's components can't show, and keeps the newest", async () => {
    const made = await saveNewModule(home.mother, { program: 'root = Panel("Old", [b])\nb = Button("Hi", @ToAssistant("Hi"))' as CheckedProgram, shareWith: [] });
    // Version 1 now names a component that is no longer registered, as if it had been removed.
    await home.connection.db.update(programVersions).set({ source: 'root = Panel("Old", [b])\nb = FancyBox("Hi")' }).where(eq(programVersions.programId, made.id));
    await saveModuleChange(home.mother, { id: made.id, program: made.source as CheckedProgram }, { basedOn: { [made.id]: 1 } });
    await expect(restoreVersion(home.mother, { id: made.id, version: 1 }, { basedOn: { [made.id]: 2 } })).rejects.toThrow("can't be shown any more");
    expect((await openModule(home.mother, { id: made.id })).version).toBe(2);
  });
});

describe("the ready pages and starters", () => {
  it.each(Object.keys(readyPages))("passes the checks: %s", async (name) => {
    const source = (readyPages as Record<string, (...given: string[]) => string>)[name]!("Grandfather", list);
    expect((await checkModule(source, { ...checks, mayUse: async () => true })).problems).toEqual([]);
  });
});

describe("tools are MCP-ready, with nothing served outside the app", () => {
  it("lists every tool with its name, schemas and whether it only reads", () => {
    const listed = mcpToolList(toolWork.map(({ tool }) => tool));
    expect(listed.length).toBe(toolWork.length);
    for (const each of listed) {
      expect(each.inputSchema).toMatchObject({ type: "object" });
      expect(each.outputSchema).toMatchObject({ type: "object" });
      expect(typeof each.annotations.readOnlyHint).toBe("boolean");
    }
  });

  it("calls a tool as one person, through the same guard", async () => {
    const client = mcpClientFor(home.mother, "screen");
    const answer = await client.callTool({ name: "list_items", arguments: { list } });
    expect(answer.isError).toBeUndefined();
    expect(answer.structuredContent).toEqual({ rows: [] });
    const refused = await mcpClientFor(home.son, "screen").callTool({ name: "add_money", arguments: {} });
    expect(refused.isError).toBe(true);
  });

  it("reads a web-search MCP server's answer as pages, with or without structure", () => {
    expect(pagesFrom({ structuredContent: { results: [{ title: "A", url: "https://example.org/a", description: "words" }] } })).toEqual([{ title: "A", url: "https://example.org/a", text: "words", published_date: null }]);
    expect(pagesFrom({ content: [{ type: "text", text: JSON.stringify({ web: { results: [{ name: "B", url: "https://example.org/b", snippet: "more" }] } }) }] })[0]).toMatchObject({ title: "B", text: "more" });
    expect(pagesFrom({ content: [{ type: "text", text: "just words" }] })).toEqual([]);
  });
});


describe("the checker's other new rules", () => {
  const card = (inside: string) => `root = Panel("One", [c])\nc = Card([Heading("A", null, "info"), ${inside}], @ToAssistant("Open it"))`;
  it.each([
    ["lists that go together but differ in length", card('Facts(["Paid by", "Due"], ["Sam"])'), "uneven-lists"],
    ["money written as a bare number", card('Amount(4200, "Rent")'), "bare-money"],
    ["two main buttons in one card", card('Button("Pay", @ToAssistant("Pay")), Button("Remind", @ToAssistant("Remind"))'), "two-main-buttons"],
    ["a dose suggestion", card('Text("Take 2 tablets extra if it hurts")'), "unsafe-words"],
    ["a code", card('Text("The alarm code is 4512")'), "unsafe-words"],
    ["a code inside Facts", card('Facts(["Alarm code"], ["4512"])'), "unsafe-words"],
    ["a PIN inside Table", card('Table(["Account", "PIN"], [["Bank"], ["1234"]])'), "unsafe-words"],
    ["an inheritance phrase without KeepsakeCard", card('Text("Grandpa watch will be left to Kiran")'), "unsafe-words"],
  ])("refuses %s", async (_, source, code) => {
    expect(await codes(source)).toContain(code);
  });

  it("allows saying where a password book is kept in Facts", async () => {
    expect(await codes(card('Facts(["Where kept"], ["Password book, top drawer"])'))).toEqual([]);
  });

  it("refuses saying who a treasured thing goes to via KeepsakeCard or family_timeline", async () => {
    const source = 'root = Panel("Treasures", [rows, b])\nthings = Query("list_treasured_objects", {}, {rows: []})\nrows = @Each(things.rows, "t", Text(t.name + " will go to Kiran"))\nb = Button("Add one", @ToAssistant("Add a treasured thing"))';
    expect(await codes(source)).toContain("unsafe-words");
    expect(await codes(source.replace("list_treasured_objects", "family_timeline"))).toContain("unsafe-words");
  });

  it("lets a card have one main button and a quiet one, and money through @Money", async () => {
    expect(await codes(card('Amount(@Money(4200), "Rent"), Button("Pay", @ToAssistant("Pay")), Button("Remind", @ToAssistant("Remind"), "quiet")'))).toEqual([]);
  });
});

describe("treasured things, codes and papers never leave the tools", () => {
  it("has no field for a recipient, a code, a password or what a paper says in any tool a screen or the AI can read", () => {
    const FORBIDDEN = /^(goes_to|recipient|left_to|inherits?|code|pin|password|passcode|combination|contents|text_of|says)$/;
    for (const { tool } of toolWork) {
      const rows = (tool.output.shape as Record<string, { element?: { shape?: Record<string, unknown> } }>).rows?.element?.shape;
      const fields = [...Object.keys(tool.output.shape), ...Object.keys(rows ?? {})];
      expect(fields.filter((field) => FORBIDDEN.test(field)), tool.name).toEqual([]);
    }
  });
});

describe("MCP search domain boundary", () => {
  it("allows exact or subdomain matches, refuses suffix lookalikes and malformed URLs", () => {
    expect(allowedSite("https://www.khanacademy.org/math", ["khanacademy.org"])).toBe(true);
    expect(allowedSite("https://es.khanacademy.org/science", ["khanacademy.org"])).toBe(true);
    expect(allowedSite("https://evil-khanacademy.org/phish", ["khanacademy.org"])).toBe(false);
    expect(allowedSite("not a url", ["khanacademy.org"])).toBe(false);
  });
});

describe("Option 2: safe AI reads for documents metadata and messages with strict boundaries", () => {
  const toolByName = (name: string) => toolWork.find(({ tool }) => tool.name === name)!.tool;

  it("keeps browser offline cache excluded for family, documents and planning", () => {
    expect(mayBeKept("messages_with")).toBe(false);
    expect(mayBeKept("list_document_records")).toBe(false);
    expect(mayBeKept("see_plan")).toBe(false);
    expect(mayBeKept("list_items")).toBe(true);
  });

  it("never exposes planning to AI reads, exposes documents metadata, and gates messages_with by context", () => {
    expect(readableByAI(toolByName("list_document_records"))).toBe(true);
    expect(readableByAI(toolByName("family_news"))).toBe(true);
    expect(readableByAI(toolByName("messages_with"))).toBe(true);
    // Planning stays exclusively in its own private surface.
    expect(toolWork.filter(({ tool }) => tool.feature === "planning" && readableByAI(tool))).toEqual([]);

    // messages_with is offered only when chat === null and the request asks about messages (or changing one that uses it).
    expect(readableFor(toolByName("messages_with"), { chat: null, request: "Show our grocery list" })).toBe(false);
    expect(readableFor(toolByName("messages_with"), { chat: null, request: "Show my messages with Grandpa" })).toBe(true);
    expect(readableFor(toolByName("messages_with"), { chat: { group: crypto.randomUUID() }, request: "Show my messages with Grandpa" })).toBe(false);
  });

  it("enforces 1:1 privacy, group-chat intersection, child safety, and hidden words at execution", async () => {
    const docSecret = await creationActions.document_record.make(home.mother, { name: "Private will note", details: { type: "will", kept_at: "Top drawer", who_knows: [home.id("Mother")] }, share_with: [] });
    const docShared = await creationActions.document_record.make(home.mother, { name: "House insurance", details: { type: "insurance", kept_at: "Blue folder", who_knows: [home.id("Mother"), home.id("Father")] }, share_with: [{ person: home.id("Father"), can: "see" }] });
    const privateList = await createList(home.mother, { name: "Mother only" });

    // Private 1:1 messages between Mother and Grandfather.
    await sendMessage(home.mother, { chat: { person: home.id("Grandfather") }, text: "See you at 5pm" });
    await sendMessage(home.grandfather, { chat: { person: home.id("Mother") }, text: "Bring the will planner notes please" });
    // Messages between Son and Grandfather, one with a child-blocked word ("casino" is a starting blocked subject).
    await sendMessage(home.son, { chat: { person: home.id("Grandfather") }, text: "Let's bake cookies" });
    await sendMessage(home.grandfather, { chat: { person: home.id("Son") }, text: "Not a casino game, let's play chess" });
    await setChoice(home.mother, { name: "subjects", person: home.id("Son"), value: { allowed: [], added: ["casino"] } });

    const { id: group } = await startGroup(home.mother, { name: "Parents", people: [home.id("Father")] });
    await makePost(home.mother, { text: "Shared news", people: ["everyone"] });
    await makePost(home.mother, { text: "Private news", people: [home.id("Mother")] });

    // In a personal chat, Mother can read documents metadata (no contents) and her own messages with Grandfather.
    const docsMine = (await runAIRead(home.mother, toolByName("list_document_records"), {}, { chat: null, safety: null, hiddenWords: [] })) as { rows: { id: string }[] };
    expect(docsMine.rows.map((row) => row.id)).toEqual(expect.arrayContaining([docSecret.id, docShared.id]));
    const msgsMother = (await runAIRead(home.mother, toolByName("messages_with"), { person: home.id("Grandfather") }, { chat: null, safety: null, hiddenWords: [] })) as { rows: { text: string }[] };
    expect(msgsMother.rows.map((row) => row.text)).toContain("See you at 5pm");

    // A non-OwnerDelegate (Grandfather) reading messages has private planning words filtered out.
    const msgsGrandfather = (await runAIRead(home.grandfather, toolByName("messages_with"), { person: home.id("Mother") }, { chat: null, safety: null, hiddenWords: ["will planner"] })) as { rows: { text: string }[] };
    expect(msgsGrandfather.rows.map((row) => row.text)).toEqual(["See you at 5pm"]);

    // Child safety filters out blocked subjects when reading messages.
    const msgsSon = (await runAIRead(home.son, toolByName("messages_with"), { person: home.id("Grandfather") }, { chat: null, safety: { reading: "young", blocked: [{ id: "casino", name: "Gambling", words: ["casino"] }] }, hiddenWords: ["will planner"] })) as { rows: { text: string }[] };
    expect(msgsSon.rows.map((row) => row.text)).toEqual(["Let's bake cookies"]);

    // In a shared group chat: messages_with is refused, private lists are refused, and documents/posts filter to what everyone in the group can see.
    await expect(runAIRead(home.mother, toolByName("messages_with"), { person: home.id("Grandfather") }, { chat: { group }, safety: null, hiddenWords: [] })).rejects.toThrow("not_found");
    await expect(runAIRead(home.mother, toolByName("list_items"), { list: privateList.id }, { chat: { group }, safety: null, hiddenWords: [] })).rejects.toThrow("not_found");
    await expect(runAIRead(home.mother, toolByName("shared_with_person"), { person: home.id("Grandfather") }, { chat: { group }, safety: null, hiddenWords: [] })).rejects.toThrow("not_found");

    const docsGroup = (await runAIRead(home.mother, toolByName("list_document_records"), {}, { chat: { group }, safety: null, hiddenWords: [] })) as { rows: { id: string }[] };
    expect(docsGroup.rows.map((row) => row.id)).toContain(docShared.id);
    expect(docsGroup.rows.map((row) => row.id)).not.toContain(docSecret.id);

    const postsGroup = (await runAIRead(home.mother, toolByName("family_news"), {}, { chat: { group }, safety: null, hiddenWords: [] })) as { rows: { text: string }[] };
    expect(postsGroup.rows.map((row) => row.text)).toContain("Shared news");
    expect(postsGroup.rows.map((row) => row.text)).not.toContain("Private news");
  });
});
