import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { recipes, EXAMPLE_LIST, EXAMPLE_TRACKER } from "@/agent/recipes";
import { applyEdit, programIn } from "@/agent/edit";
import { checksFor, gather } from "@/agent/context";
import { createList } from "@/server/records/lists";
import { addEntry, createTracker, entriesOfTracker } from "@/server/records/trackers";
import { addToHome, myHome, openModule, saveModuleChange, saveNewModule } from "@/server/programs";
import { checkModule, type CheckWith } from "@/server/programs/check";
import { startOf } from "@/shared/trackers";
import { freshHome, type TestHome } from "./home";

let home: TestHome;
let checks: CheckWith;
let list: string;
let tracker: string;
beforeAll(async () => {
  home = await freshHome();
  list = (await createList(home.mother, { name: "Groceries", share_with: [{ person: home.id("Father"), can: "add" }] })).id;
  tracker = (
    await createTracker(home.mother, {
      name: "Reading",
      fields: [
        { key: "book", label: "Book", type: "text", required: true },
        { key: "pages", label: "Pages", type: "number" },
        { key: "date", label: "When", type: "date" },
      ],
    })
  ).id;
  checks = await checksFor(home.mother, (await gather(home.mother)).screenTools);
});
afterAll(() => home.connection.close());

const groceries = () => recipes[0]!.program.replaceAll(EXAMPLE_LIST, list);
const codes = async (source: string) => (await checkModule(source, checks)).problems.map((problem) => problem.code);

describe("checking a program", () => {
  it.each(recipes.map((recipe) => [recipe.name, recipe.program]))("passes the example: %s", async (_, program) => {
    expect(await codes(program.replaceAll(EXAMPLE_LIST, list).replaceAll(EXAMPLE_TRACKER, tracker))).toEqual([]);
  });

  const swap = (from: string, to: string) => {
    const changed = groceries().replace(from, to);
    expect(changed).not.toBe(groceries());
    return changed;
  };
  it.each([
    ["a tool that doesn't exist", () => swap("add_item", "buy_item"), "no-such-tool"],
    ["a save used as a query", () => swap('Query("list_items"', 'Query("add_item"'), "no-such-tool"],
    ["an input the tool doesn't have", () => swap("{id: $id}", "{item: $id}"), "unknown-input"],
    ["a field the rows don't have", () => swap("i.done", "i.ticked"), "unknown-field"],
    ["a list this person can't use", () => groceries().replaceAll(list, crypto.randomUUID()), "no-such-thing"],
    ["an example's placeholder id", () => recipes[0]!.program, "no-such-thing"],
    ["a repeating query", () => swap("{rows: []})", "{rows: []}, 5)"), "timed-query"],
    ["a component that isn't ours", () => swap("TextBox(", "FancyBox("), "unknown-component"],
    ["a program that was cut off", () => groceries().slice(0, -20), "incomplete"],
    ["a web address", () => swap("Nothing to pack yet.", "See https://example.com"), "outside-address"],
    ["only words", () => 'root = Panel("Hello", [t])\nt = Text("Here is your list")', "only-words"],
    ["a tracker field that isn't recorded", () =>
      recipes[2]!.program.replaceAll(EXAMPLE_TRACKER, tracker).replace("pages: $pages", "chapters: $pages"), "unknown-field"],
  ])("refuses %s", async (_, source, code) => {
    expect(await codes(source())).toContain(code);
  });
});

describe("the program in an answer", () => {
  it("drops the words around it", () => {
    expect(programIn('Sure!\n```openui-lang\nroot = Panel("A", [])\n```\nEnjoy.')).toBe('root = Panel("A", [])');
    expect(programIn("I added that for you.")).toBe("");
  });

  it("joins a change without touching the other lines", () => {
    const edit = applyEdit(
      groceries(),
      'root = Panel("Packing for Goa", [left, newBox, addBtn, empty, rows])\nleft = Stat("Left", @Count(@Filter(items.rows, "done", "==", false)))',
    )!;
    expect(edit.changes).toMatchObject({ changed: ["root"], gone: [], added: ["left"] });
    for (const line of groceries().split("\n").slice(1)) expect(edit.source.split("\n")).toContain(line);
  });

  it("refuses an answer that rewrites the screen", () => {
    expect(applyEdit(groceries(), groceries().replaceAll("rows", "lines").replaceAll("$new", "$typed"))).toBeNull();
  });
});

describe("saved modules", () => {
  const save = async (source: string) => {
    const { program } = await checkModule(source, checks);
    return saveNewModule(home.mother, { program: program!, shareWith: [{ person: home.id("Father"), can: "add" }] });
  };

  it("keeps the newer one when two people change it at once", async () => {
    const saved = await save(groceries());
    const { program } = await checkModule(groceries().replace("Packing for Goa", "Shopping"), checks);
    const change = (who: "mother" | "father") =>
      saveModuleChange(home[who], { id: saved.id, program: program! }, { basedOn: { [saved.id]: 1 } });
    expect(await change("father")).toMatchObject({ version: 2, title: "Shopping" });
    await expect(change("mother")).rejects.toThrow("out_of_date");
  });

  it("puts a shared module on both homes, marked with who added it", async () => {
    const saved = await save(groceries());
    await addToHome(home.mother, { id: saved.id });
    expect((await myHome(home.mother, {})).modules).toMatchObject([{ id: saved.id, addedBy: null }]);
    expect((await myHome(home.father, {})).modules).toMatchObject([{ id: saved.id, addedBy: "Mother", mayChange: true }]);
    expect((await myHome(home.son, {})).modules).toEqual([]);
    await expect(openModule(home.son, { id: saved.id })).rejects.toThrow("not_found");
    await expect(addToHome(home.son, { id: saved.id })).rejects.toThrow("not_found");
  });
});

describe("trackers", () => {
  it.each([
    ["today", "2026-12-16"],
    ["this_week", "2026-12-14"],
    ["this_month", "2026-12-01"],
    ["this_year", "2026-01-01"],
  ] as const)("start %s on %s", (period, first) => expect(startOf(period, "2026-12-16")).toBe(first));

  it("start the week on Monday, even on a Sunday in a new month", () => {
    expect(startOf("this_week", "2026-11-01")).toBe("2026-10-26");
  });

  it("turn typed words into the right kind of value", async () => {
    await addEntry(home.mother, { tracker, values: { book: " Malgudi Days ", pages: "1,200" }, date: "2026-12-01" });
    expect(await entriesOfTracker(home.mother, { tracker })).toMatchObject([
      { date: "2026-12-01", book: "Malgudi Days", pages: 1200 },
    ]);
  });

  it.each([
    [{ book: "A", pages: "lots" }, "Pages isn't a number."],
    [{ pages: "3" }, "Book is missing."],
    [{ book: "A", colour: "red" }, /doesn't record "colour"/],
    [{ book: "" }, "Book is missing."],
  ])("refuse %j", async (values, message) => {
    await expect(addEntry(home.mother, { tracker, values })).rejects.toThrow(message);
  });
});
