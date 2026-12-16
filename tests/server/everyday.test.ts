import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { runTool, toolNamesToOpen, toolsFor } from "@/agent/tools";
import { personOf } from "@/server/people";
import { setFeature } from "@/server/permissions/settings";
import { bringBack, setSharing, sharingOf } from "@/server/permissions/sharing";
import { split, toHundredths, whoOwes } from "@/server/engines/money";
import { addEvent, eventsIn, freeDays } from "@/server/records/events";
import { addMoney, createMoneyBook, entriesOfBook, moneyOwed, moneySummary } from "@/server/records/expenses";
import { link, linksOf, unlink } from "@/server/records/links";
import { addTask, createTaskList, giveTask, myTasks, myTaskLists, removeTask, tasksOfList, tickTask } from "@/server/records/tasks";
import { daysItFallsOn } from "@/shared/repeat";
import { freshHome, type TestHome } from "./home";

// A Wednesday.
const NOW = new Date("2026-12-16T06:00:00Z");
let home: TestHome;
beforeAll(async () => {
  home = await freshHome();
  vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
});
afterAll(async () => {
  vi.useRealTimers();
  await home.connection.close();
});

const hidden = (work: Promise<unknown>) => expect(work).rejects.toThrow("not_found");
const names = (rows: { name: string }[]) => rows.map((row) => row.name).sort();

describe("a chore list", () => {
  let list: string;
  beforeAll(async () => {
    const made = await createTaskList(home.mother, {
      name: "Chores",
      tasks: [
        { name: "Feed the cat", person: home.id("Son") },
        { name: "Pay the school fees", person: home.id("Mother") },
        { name: "Wash the car", person: home.id("Father") },
        { name: "Water the garden" },
      ],
    });
    list = made.id;
  });

  it("shows whoever made it everything, and each other person only their own part", async () => {
    expect(names(await tasksOfList(home.mother, { list }))).toEqual(["Feed the cat", "Pay the school fees", "Wash the car", "Water the garden"]);
    expect(names(await tasksOfList(home.son, { list }))).toEqual(["Feed the cat", "Water the garden"]);
    expect(names(await tasksOfList(home.father, { list }))).toEqual(["Wash the car", "Water the garden"]);
    expect(JSON.stringify(await tasksOfList(home.son, { list }))).not.toMatch(/fees|car|Father/i);
  });

  it("opens to people by being given a job, and to nobody else", async () => {
    expect((await myTaskLists(home.son, {})).map((each) => each.id)).toEqual([list]);
    for (const other of [home.aunt, home.grandfather]) await hidden(tasksOfList(other, { list }));
  });

  it("lets a child tick their own job, though children don't start with tasks", async () => {
    const { db } = home.connection;
    const son = (await personOf(db, home.son))!;
    expect((await toolsFor(db, son, "screen")).map((tool) => tool.name)).not.toContain("tick_task");
    expect(await toolNamesToOpen(db, son)).toContain("tick_task");
    const [mine] = (await tasksOfList(home.son, { list })).filter((row) => row.mine);
    await tickTask(home.son, { id: mine!.id }, { basedOn: { [mine!.id]: 1 } });
    expect((await tasksOfList(home.mother, { list })).find((row) => row.id === mine!.id)).toMatchObject({ done: true, who: "Son" });
    await tickTask(home.son, { id: mine!.id }, { basedOn: { [mine!.id]: 2 } });
    expect((await tasksOfList(home.son, { list })).find((row) => row.id === mine!.id)).toMatchObject({ done: false });
  });

  it("never lets a child reach someone else's job, even by its id", async () => {
    const fees = (await tasksOfList(home.mother, { list })).find((row) => row.name === "Pay the school fees")!;
    await hidden(tickTask(home.son, { id: fees.id }));
    await hidden(removeTask(home.son, { id: fees.id }));
    await hidden(giveTask(home.son, { id: fees.id, person: home.id("Son") }));
    await hidden(tickTask(home.aunt, { id: fees.id }));
  });

  it("lets a child take on a free job, but not make a list or give jobs out", async () => {
    const garden = (await tasksOfList(home.son, { list })).find((row) => row.name === "Water the garden")!;
    await giveTask(home.son, { id: garden.id, person: home.id("Son") });
    expect((await myTasks(home.son, {})).map((row) => row.name).sort()).toEqual(["Feed the cat", "Water the garden"]);
    await hidden(createTaskList(home.son, { name: "Mine" }));
    await hidden(addTask(home.son, { list, name: "More cake" }));

    await setFeature(home.mother, { feature: "tasks", person: home.id("Son"), answer: "on" });
    const own = await createTaskList(home.son, { name: "Mine", tasks: [{ name: "Tidy my toys", person: home.id("Son") }] });
    await expect(addTask(home.son, { list: own.id, name: "Do my homework", person: home.id("Father") })).rejects.toThrow("Ask a grown-up");
    // Once the Owner turns it off for him, even his own jobs can only be looked at.
    await setFeature(home.mother, { feature: "tasks", person: home.id("Son"), answer: "off" });
    expect(await tasksOfList(home.son, { list })).toHaveLength(2);
    await hidden(tickTask(home.son, { id: garden.id }));
    await setFeature(home.mother, { feature: "tasks", person: home.id("Son"), answer: null });
  });

  it("gives jobs that repeat to each person in turn", async () => {
    await addTask(home.mother, {
      list,
      name: "Take out the bins",
      turns: [home.id("Son"), home.id("Father")],
      due: "2026-12-16",
      repeats: { every: "day" },
    });
    const bins = (await tasksOfList(home.mother, { list, period: "next_7_days" })).filter((row) => row.name === "Take out the bins");
    expect(bins.map((row) => [row.date, row.who])).toEqual([
      ["2026-12-16", "Son"],
      ["2026-12-17", "Father"],
      ["2026-12-18", "Son"],
      ["2026-12-19", "Father"],
      ["2026-12-20", "Son"],
      ["2026-12-21", "Father"],
      ["2026-12-22", "Son"],
    ]);
    const sons = (await tasksOfList(home.son, { list, period: "next_7_days" })).filter((row) => row.name === "Take out the bins");
    expect(sons.map((row) => row.day)).toEqual(["Today", "18 Dec", "20 Dec", "22 Dec"]);
    await tickTask(home.son, { id: bins[0]!.id, date: "2026-12-16" });
    const after = (await tasksOfList(home.mother, { list, period: "next_7_days" })).filter((row) => row.name === "Take out the bins");
    expect(after.filter((row) => row.done).map((row) => row.date)).toEqual(["2026-12-16"]);
    await hidden(tickTask(home.son, { id: bins[0]!.id, date: "2026-12-17" }));
    await expect(tickTask(home.mother, { id: bins[0]!.id, date: "2026-12-20" })).rejects.toThrow("too early");
  });

  it("works the same through the tools a screen uses, where a blank person means nobody", async () => {
    const { result } = await runTool(home.mother, "screen", "add_task", { list, name: "Buy stamps", person: "", due: "" }, { requestKey: crypto.randomUUID(), basedOn: {} });
    expect(result).toEqual({ id: expect.any(String) });
    const { result: seen, versions } = await runTool(home.son, "screen", "list_tasks", { list });
    const rows = (seen as { rows: { id: string; name: string }[] }).rows;
    const stamps = rows.find((row) => row.name === "Buy stamps")!;
    expect(stamps).toMatchObject({ who: "Anyone", day: "Any time" });
    expect(stamps).not.toHaveProperty("version");
    expect(versions[stamps.id]).toBe(1);
  });
});

describe("things that repeat", () => {
  it.each([
    ["every two weeks on two days", "2026-12-01", { every: "week", times: 2, on: ["tue", "fri"] }, "2026-12-01", "2026-12-31", ["2026-12-01", "2026-12-04", "2026-12-15", "2026-12-18", "2026-12-29"]],
    ["on the 31st, in shorter months too", "2026-01-31", { every: "month" }, "2026-02-01", "2026-05-31", ["2026-02-28", "2026-03-31", "2026-04-30", "2026-05-31"]],
    ["on a leap day", "2024-02-29", { every: "year" }, "2026-01-01", "2028-12-31", ["2026-02-28", "2027-02-28", "2028-02-29"]],
    ["until a day", "2026-12-10", { every: "day", times: 3, until: "2026-12-17" }, "2026-12-12", "2026-12-31", ["2026-12-13", "2026-12-16"]],
    ["from long ago", "1950-03-05", { every: "day" }, "2026-12-30", "2026-12-31", ["2026-12-30", "2026-12-31"]],
  ] as const)("fall %s", (_, start, rule, from, to, days) => {
    expect(daysItFallsOn(start, rule as never, from, to)).toEqual(days);
  });
});

describe("the calendar", () => {
  it("keeps each event to the people it's for", async () => {
    await addEvent(home.mother, { name: "School play", date: "2026-12-18", time: "17:30", share_with: [{ person: "everyone", can: "see" }] });
    await addEvent(home.mother, { name: "Surprise party", date: "2026-12-19", share_with: [{ person: home.id("Father"), can: "see" }] });
    await addEvent(home.father, { name: "Dentist", date: "2026-12-17" });
    const seen = async (who: "mother" | "father" | "son") => names(await eventsIn(home[who], {}));
    expect(await seen("mother")).toEqual(["School play", "Surprise party"]);
    expect(await seen("father")).toEqual(["Dentist", "School play", "Surprise party"]);
    expect(await seen("son")).toEqual(["School play"]);
    await hidden(addEvent(home.son, { name: "My party", date: "2026-12-20" }));
  });

  it("brings birthdays round every year and counts the age", async () => {
    await addEvent(home.father, { name: "Son's birthday", date: "2018-12-25", kind: "birthday", share_with: [{ person: "everyone", can: "see" }] });
    expect((await eventsIn(home.son, {})).find((event) => event.kind === "birthday")).toMatchObject({ date: "2026-12-25", years: 8, days_away: 9 });
  });

  it("finds free days without saying what fills the others", async () => {
    const free = (await freeDays(home.father, { period: "next_7_days" })).map((day) => day.date);
    expect(free).toEqual(["2026-12-16", "2026-12-20", "2026-12-21", "2026-12-22"]);
    expect((await freeDays(home.son, { period: "next_7_days" })).map((day) => day.date)).toContain("2026-12-17");
  });

  it("can have an event put away and brought back", async () => {
    const [play] = (await eventsIn(home.mother, {})).filter((event) => event.name === "School play");
    await runTool(home.mother, "screen", "remove_event", { id: play!.id }, { basedOn: {}, requestKey: crypto.randomUUID() });
    expect(names(await eventsIn(home.mother, {}))).not.toContain("School play");
    await hidden(bringBack(home.father, { id: play!.id }));
    await bringBack(home.mother, { id: play!.id });
    expect(names(await eventsIn(home.mother, {}))).toContain("School play");
  });
});

describe("money", () => {
  let book: string;
  beforeAll(async () => {
    const monthly = { date: "2026-11-01", repeats: { every: "month" as const } };
    const made = await createMoneyBook(home.mother, {
      name: "Household",
      share_with: [{ person: home.id("Father"), can: "add" }],
      entries: [
        { kind: "income", name: "Salary", amount: 95000, ...monthly, paid_by: home.id("Father") },
        { kind: "bill", name: "Rent", amount: 22000, category: "Home", ...monthly },
        { kind: "spending", name: "Groceries", amount: 14500, category: "Food", date: "2026-12-05" },
        { kind: "bill", name: "School", amount: 12000, category: "School", ...monthly },
        { kind: "loan", name: "Loan", amount: 9800, category: "Loan", ...monthly },
        { kind: "spending", name: "Medicine", amount: "4,200", category: "Health", date: "2026-12-09" },
        { kind: "spending", name: "Travel", amount: 6500, category: "Travel", date: "2026-12-11" },
      ],
    });
    book = made.id;
  });

  it("adds up a month, with what repeats counted once", async () => {
    const month = await moneySummary(home.father, { book, period: "this_month" });
    expect(month).toMatchObject({ income: 95000, spent: 69000, saved: 0, left: 26000 });
    expect(month.rows[0]).toEqual({ name: "Home", amount: 22000 });
    expect(await entriesOfBook(home.father, { book, period: "this_month" })).toHaveLength(7);
  });

  it("is hidden from everyone it isn't shared with", async () => {
    for (const other of [home.son, home.aunt]) {
      await hidden(moneySummary(other, { book }));
      await hidden(entriesOfBook(other, { book }));
      await hidden(addMoney(other, { book, kind: "spending", name: "Sweets", amount: 10 }));
    }
  });

  it("works out who owes whom, to the last paisa", async () => {
    const trip = await createMoneyBook(home.mother, { name: "Goa", share_with: [{ person: "everyone", can: "add" }] });
    const [mother, father, aunt] = ["Mother", "Father", "Aunt"].map((name) => home.id(name)) as [string, string, string];
    const add = (amount: number, paid_by: string, shared_by: string[], kind: "spending" | "paid_back" = "spending") =>
      addMoney(home.mother, { book: trip.id, kind, name: "Something", amount, paid_by, shared_by });
    await add(100, mother, [mother, father, aunt]);
    const owed = await moneyOwed(home.aunt, { book: trip.id });
    expect(owed.every((each) => each.to === "Mother")).toBe(true);
    expect(owed.reduce((sum, each) => sum + toHundredths(each.amount), 0)).toBe(10000 - split(10000, [mother, father, aunt].sort()).get(mother)!);
    for (const each of owed) await add(each.amount, each.from_id, [mother], "paid_back");
    expect(await moneyOwed(home.mother, { book: trip.id })).toEqual([]);
  });

  it("splits without losing anything, whatever the amount", () => {
    for (let amount = 1; amount < 500; amount += 7) {
      const parts = [...split(amount, ["a", "b", "c", "d", "e", "f", "g"]).values()];
      expect(parts.reduce((sum, part) => sum + part, 0)).toBe(amount);
      expect(Math.max(...parts) - Math.min(...parts)).toBeLessThanOrEqual(1);
    }
    expect(whoOwes([])).toEqual([]);
  });

  it.each([["", "above zero"], ["lots", "above zero"], [-5, "above zero"], [0, "above zero"]])("refuses the amount %j", async (amount, words) => {
    await expect(addMoney(home.mother, { book, kind: "spending", name: "X", amount })).rejects.toThrow(words);
  });
});

describe("links between records", () => {
  it("show only when both ends may be seen", async () => {
    const secret = await createTaskList(home.mother, { name: "Secret plans" });
    const shared = await createTaskList(home.mother, { name: "Open plans", share_with: [{ person: "everyone", can: "see" }] });
    const ends = { from: { thing: shared.id }, kind: "depends_on" as const, to: { thing: secret.id } };
    await link(home.mother, ends);
    await link(home.mother, ends);
    expect(await linksOf(home.mother, { of: { thing: shared.id } })).toHaveLength(1);
    expect(await linksOf(home.father, { of: { thing: shared.id } })).toEqual([]);
    await hidden(linksOf(home.father, { of: { thing: secret.id } }));
    await hidden(link(home.father, ends));
  });

  it("between two people show to them and to whoever runs the home, not to others", async () => {
    await link(home.aunt, { from: { person: home.id("Aunt") }, kind: "cares_for", to: { person: home.id("Grandfather") } });
    const seen = async (who: "aunt" | "grandfather" | "mother" | "son") => (await linksOf(home[who], { of: { person: home.id("Grandfather") } })).length;
    expect([await seen("aunt"), await seen("grandfather"), await seen("mother"), await seen("son")]).toEqual([1, 1, 1, 0]);
    const [found] = await linksOf(home.aunt, { of: { person: home.id("Aunt") } });
    await hidden(unlink(home.son, { id: found!.id }));
    await unlink(home.aunt, { id: found!.id });
  });
});

describe("sharing", () => {
  it("changes at once, says its version, and reaches people who join later when it's for everyone", async () => {
    const { id } = await createTaskList(home.mother, { name: "Spring clean" });
    const now = await sharingOf(home.mother, { id });
    await setSharing(home.mother, { id, people: [], everyone: "see" }, { basedOn: { [id]: now.version } });
    expect((await myTaskLists(home.grandfather, {})).map((each) => each.id)).toContain(id);
    await expect(setSharing(home.mother, { id, people: [], everyone: null }, { basedOn: { [id]: now.version } })).rejects.toThrow("out_of_date");
    await hidden(setSharing(home.father, { id, people: [], everyone: null }));
    await setSharing(home.mother, { id, people: [{ person: home.id("Aunt"), can: "change" }], everyone: null });
    await hidden(tasksOfList(home.grandfather, { list: id }));
    // Someone who may change the list sees all of it and can give jobs out.
    await addTask(home.aunt, { list: id, name: "Windows", person: home.id("Grandfather") });
    expect(names(await tasksOfList(home.grandfather, { list: id }))).toEqual(["Windows"]);
  });
});
