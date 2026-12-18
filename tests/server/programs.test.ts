import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createParser } from "@openuidev/lang-core";
import { recipes, EXAMPLE_BOOK, EXAMPLE_LIST, EXAMPLE_TRACKER } from "@/agent/recipes";
import { createMoneyBook } from "@/server/records/expenses";
import { applyEdit, programIn } from "@/agent/edit";
import { checksFor, gather } from "@/agent/context";
import { createList } from "@/server/records/lists";
import { addEntry, createTracker, entriesOfTracker } from "@/server/records/trackers";
import { addToHome, myHome, openModule, saveModuleChange, saveNewModule } from "@/server/programs";
import { checkModule, componentsIn, librarySpec, rendersToday, type CheckWith } from "@/server/programs/check";
import { startOf } from "@/shared/days";
import { freshHome, type TestHome } from "./home";

let home: TestHome;
let checks: CheckWith;
let list: string;
let tracker: string;
let book: string;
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
  book = (await createMoneyBook(home.mother, { name: "Home", share_with: [] })).id;
  checks = await checksFor(home.mother, (await gather(home.mother)).screenTools);
});
afterAll(() => home.connection.close());

const groceries = () => recipes[0]!.program.replaceAll(EXAMPLE_LIST, list);
const codes = async (source: string) => (await checkModule(source, checks)).problems.map((problem) => problem.code);

describe("checking a program", () => {
  it.each(recipes.map((recipe) => [recipe.name, recipe.program]))("passes the example: %s", async (_, program) => {
    expect(await codes(program.replaceAll(EXAMPLE_LIST, list).replaceAll(EXAMPLE_TRACKER, tracker).replaceAll(EXAMPLE_BOOK, book))).toEqual([]);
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
    ["an AI setup tool written directly in the program", () =>
      'root = Panel("Books", [box])\n$b = ""\nt = create_tracker("Books", [{key: "book", label: "Book", type: "text"}])\nitems = Query("tracker_entries", {tracker: t.id}, {rows: []})\nbox = TextBox("Book", $b)', "no-such-tool"],
    ["an object property used where a record id is required", () =>
      `${recipes[2]!.program.replaceAll(EXAMPLE_TRACKER, tracker).replaceAll(`"${tracker}"`, "fakeTracker.id")}\nfakeTracker = {name: "Reading"}`, "wrong-input"],
  ])("refuses %s", async (_, source, code) => {
    expect(await codes(source())).toContain(code);
  });
});

describe("pieces, Cards and nesting", () => {
  const pieces = `root = Panel("A bill", [bill])
bill = Card([head, facts, cover, amount, stats], @ToAssistant("Who could pay this?"), null, "normal", "money")
head = Heading("Electricity", "Due on the 4th", "home")
facts = Facts(["Paid by", "Account"], ["Sam", "Household"], null)
cover = Cover("Sam", null, "pays it", "could step in")
amount = Amount(@Money(4200), "This month", "bad")
stats = Row([Stat("Done", 2), Stat("Left", 3)])`;

  it("lets a Card hold pieces, a Row and a Stack", async () => {
    expect(await codes(pieces)).toEqual([]);
    expect(await codes(pieces.replace("stats = Row([Stat(\"Done\", 2), Stat(\"Left\", 3)])", "stats = Stack([Stat(\"Done\", 2), Stat(\"Left\", 3)])"))).toEqual([]);
  });

  it("refuses a Card inside another Card, straight or through a Row", async () => {
    const inside = (between: string) => `root = Panel("One", [outer])
outer = Card([${between}])
${between === "inner" ? "inner = Card([head])" : "row = Row([inner])\ninner = Card([head])"}
head = Heading("A", null, "info")`;
    expect(await codes(inside("inner"))).not.toEqual([]);
    expect(await codes(inside("row"))).toContain("card-in-card");
  });

  it("keeps a Row to four things", async () => {
    const five = `root = Panel("Many", [row])
row = Row([one, two, three, four, five])
one = Stat("One", 1)
two = Stat("Two", 2)
three = Stat("Three", 3)
four = Stat("Four", 4)
five = Stat("Five", 5)`;
    expect(await codes(five)).toContain("wrong-value");
  });

  it("still shows screens made with the old ready-made cards, and lets them be changed", async () => {
    const old = `root = Panel("A home", [bill, duty, keep, account])
bill = BillCard("Rent", 22000, "1st", "Sam", null)
duty = DutyCard("School run", null, "Aarav", "Sam", "Weekdays", null)
keep = KeepsakeCard("The watch", "It still runs.", "Grandpa")
account = AccountCard("Bank", "Current", null, null, null)`;
    // Today's components still show it as it was saved.
    expect(rendersToday(old, "module")).toEqual([]);
    // A change to it keeps the cards it already had.
    const changed = `${old.replace('[bill, duty, keep, account]', '[bill, duty, keep, account, more]')}\nmore = Button("Tidy this up", @ToAssistant("Tidy this up"))`;
    expect(await codes(changed)).toContain("legacy");
    expect((await checkModule(changed, { ...checks, kept: componentsIn(old) })).problems).toEqual([]);
  });

  it("draws while it is still arriving, after any line", () => {
    const parser = createParser(librarySpec.schema!, librarySpec.root!);
    const lines = pieces.split("\n");
    for (let upTo = 1; upTo <= lines.length; upTo++) {
      expect(() => parser.parse(lines.slice(0, upTo).join("\n"))).not.toThrow();
      // And half way through the line that is arriving.
      expect(() => parser.parse(`${lines.slice(0, upTo).join("\n").slice(0, -1)}`)).not.toThrow();
    }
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
    return saveNewModule(home.mother, { program: program!, shareWith: [{ person: home.id("Father"), can: "change" }] });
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
