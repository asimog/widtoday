import { globSync, readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { toolNamesToOpen, toolsFor } from "@/agent/tools";
import { backedUp, backupLines, restore, startBackup } from "@/server/backup";
import { whatIf } from "@/server/engines/what-if";
import { personOf } from "@/server/people";
import { childDevices, makeLink, setChildMode } from "@/server/people/manage";
import { featuresFor } from "@/server/permissions/guard";
import { seeFeatures } from "@/server/permissions/settings";
import { creationActions } from "@/server/records/creations";
import { createMoneyBook } from "@/server/records/expenses";
import { addPlan, changePlan, runWhatIf, seePlans, setPlanLevel } from "@/server/records/planning";
import { planRecords } from "@/server/records/planning/tables";
import { blockedIn, chosen, closeReport, openReports, reportWrong, safetyFor, seeSafety, setChoice, soundsWorried } from "@/server/safety";
import { find } from "@/server/search";
import type { FamilyMap } from "@/shared/planning";
import { emptyDatabase, freshHome, type TestHome } from "./home";

let home: TestHome;
beforeAll(async () => void (home = await freshHome()));
afterAll(() => home.connection.close());
const hidden = (work: Promise<unknown>) => expect(work).rejects.toThrow("not_found");
const others = () => [home.aunt, home.son, home.grandfather];

describe("private planning", () => {
  it("can't be used or noticed by anyone but the Owner and OwnerDelegate", async () => {
    const { id } = await addPlan(home.mother, { part: "wish", title: "Play old songs", about_person: home.id("Mother") });
    for (const other of others()) {
      await hidden(seePlans(other, {}));
      await hidden(addPlan(other, { part: "wish", title: "X" }));
      await hidden(setPlanLevel(other, { id, level: 2 }));
      await hidden(runWhatIf(other, { person: home.id("Mother"), situation: "died" }));
      const person = (await personOf(home.connection.db, other))!;
      const seen = JSON.stringify([
        await featuresFor(home.connection.db, person), await toolsFor(home.connection.db, person, "screen"), await toolsFor(home.connection.db, person, "agent"),
        await toolNamesToOpen(home.connection.db, person), await find(other, { words: "old songs" }),
      ]);
      expect(seen).not.toMatch(/planning|old songs|what_if|KeepKeepsake|KeepRecipe|PlanHome|GapCard/i);
    }
    expect((await seeFeatures(home.mother, {})).find((each) => each.id === "planning")!.people.map((each) => each.name)).toEqual(["Father"]);
    expect(await seePlans(home.father, {})).toMatchObject([{ title: "Play old songs", settled: "Wish" }]);
    expect(JSON.stringify(await home.connection.db.select().from(planRecords))).not.toContain("old songs");
  });

  it("moves up one level at a time, only with what each level needs", async () => {
    const { id } = await addPlan(home.mother, { part: "paper", title: "House papers" });
    await expect(setPlanLevel(home.mother, { id, level: 4 })).rejects.toThrow("one step");
    await setPlanLevel(home.mother, { id, level: 2 });
    await setPlanLevel(home.mother, { id, level: 3 });
    await expect(setPlanLevel(home.mother, { id, level: 4 })).rejects.toThrow("date and where");
    await setPlanLevel(home.mother, { id, level: 4, document_date: "2026-01-02", document_place: "Bank" });
    await setPlanLevel(home.mother, { id, level: 5, reviewed_by: "Ms Shah", reviewed_on: "2026-02-03" });
    const settled = async () => (await seePlans(home.mother, { part: "paper" })).find((each) => each.id === id)!.settled;
    expect(await settled()).toBe("Reviewed by Ms Shah, 2026-02-03 — recorded by the member");
    await setPlanLevel(home.father, { id, level: 1 });
    expect(await settled()).toBe("Wish");
  });

  it("shows two different answers to the same question as disputed", async () => {
    const watch = await creationActions.object.make(home.mother, { name: "The watch", details: {}, share_with: [{ person: home.id("Father"), can: "see" }] });
    const one = await addPlan(home.mother, { part: "keepsake", title: "The watch", about_thing: watch.id, person: home.id("Son") });
    await addPlan(home.father, { part: "keepsake", title: "The watch", about_thing: watch.id, person: home.id("Aunt") });
    expect((await seePlans(home.mother, { part: "keepsake" })).map((each) => each.disputed)).toEqual([true, true]);
    await changePlan(home.mother, { id: one.id, person: home.id("Aunt") });
    expect((await seePlans(home.mother, { part: "keepsake" })).map((each) => each.disputed)).toEqual([false, false]);
  });
});

const map = (change: Partial<FamilyMap> = {}): FamilyMap => ({
  people: [{ id: "m", name: "Mother", role: "owner" }, { id: "f", name: "Father", role: "owner_delegate" }, { id: "g", name: "Grandfather", role: "grandparent" }, { id: "s", name: "Son", role: "child" }],
  duties: [], income: [], spending: 0, savings: null, papers: [], decisions: { guardian: true, executor: true, wishes: ["m"], unassigned: [] }, ...change,
});
const care = (what: string, forWho: string, doneBy: string | null, standIn: string | null = null) =>
  ({ id: what, kind: "care", what, forWho, doneBy, standIn, source: "recorded" }) as const;

describe("what if someone couldn't be there", () => {
  it("finds what is left without anyone, and says why", () => {
    const look = whatIf(map({ duties: [care("School run", "s", "m"), care("Dinner", "s", "m", "f"), care("Bedtime", "s", "m", "s")] }), "m", "away");
    expect(look.gaps.map((gap) => [gap.what, gap.why])).toEqual([
      ["School run", "Nobody is down to step in."],
      ["Bedtime", "Son is down to step in, but couldn't on their own."],
    ]);
    expect(look.depends.find((each) => each.what === "Dinner")).toMatchObject({ coveredBy: "Father" });
  });

  it("shows two people who rely on each other as a loop, and still finishes", () => {
    const look = whatIf(map({ duties: [care("Medicine", "g", "f"), care("Rides", "f", "g"), care("School run", "s", "m", "g")] }), "m", "unable");
    expect(look.loops.map((loop) => [...loop].sort())).toEqual([["Father", "Grandfather"]]);
    expect(look.gaps).toEqual([]);
    const without = whatIf(map({ duties: [care("Medicine", "g", "f"), care("School run", "s", "f", "g")] }), "f", "unable");
    expect(without.gaps.map((gap) => gap.what)).toEqual(["Medicine", "School run"]);
  });

  it("works out one income, and how long savings last", () => {
    const money = map({ income: [{ name: "Pay", by: "m", amount: 80000 }, { name: "Pay", by: "f", amount: 50000 }], spending: 60000, savings: 45000 });
    expect(whatIf(money, "m", "died").money).toMatchObject({ incomeThen: 50000, leftEachMonth: -10000, monthsSavingsLast: 4 });
    expect(whatIf(money, "m", "away").money).toMatchObject({ incomeThen: 130000, monthsSavingsLast: null });
  });

  it("uses the family's own records, gives the same answer each time, and shows what a fix changed", async () => {
    const papers = { type: "insurance", who_knows: [home.id("Mother")] } as const;
    const { id } = await creationActions.document_record.make(home.mother, { name: "Car insurance", details: papers });
    await createMoneyBook(home.mother, { name: "Home", entries: [{ kind: "income", name: "Pay", amount: 90000, repeats: { every: "month" }, paid_by: home.id("Mother") }, { kind: "bill", name: "Rent", amount: 30000, repeats: { every: "month" }, paid_by: home.id("Mother") }] });
    const ask = { person: home.id("Mother"), situation: "died" } as const;
    const first = await runWhatIf(home.mother, ask);
    expect(await runWhatIf(home.mother, ask)).toEqual(first);
    expect(first.gaps.map((gap) => gap.what)).toEqual(expect.arrayContaining(["Car insurance", "Rent", "A guardian for Son"]));
    expect(first.gaps.find((gap) => gap.what === "Rent")).toMatchObject({ source: "inferred" });
    expect(first.money).toMatchObject({ incomeNow: 90000, incomeThen: 0, spending: 30000 });
    await creationActions.document_record.change(home.mother, { id, details: { who_knows: [home.id("Mother"), home.id("Father")] } });
    const after = await runWhatIf(home.mother, { ...ask, before: first });
    expect(after.since!.solved.map((gap) => gap.what)).toEqual(["Car insurance"]);
    // Father can't see the Mother's private records, so they don't appear for him.
    expect((await runWhatIf(home.father, ask)).gaps.map((gap) => gap.what)).not.toContain("Rent");
  });
});

describe("keeping children safe", () => {
  it("starts careful, and only the people who run the home can change it", async () => {
    const { db } = home.connection;
    const son = (await personOf(db, home.son))!;
    const safety = async () => safetyFor(db, son);
    expect(blockedIn("a night at the Casino!", await safety())).toEqual(["Gambling"]);
    expect(blockedIn("We live in Essex and sing", await safety())).toEqual([]);
    for (const other of others()) await hidden(setChoice(other, { name: "subjects", person: null, value: { allowed: ["gambling"], added: [] } }));
    await setChoice(home.mother, { name: "subjects", person: home.id("Son"), value: { allowed: ["gambling"], added: ["spiders"] } });
    expect(blockedIn("a casino full of spiders", await safety())).toEqual(["spiders"]);
    await setChoice(home.mother, { name: "age_band", person: home.id("Son"), value: "9_12" });
    expect((await safety())!.reading).toContain("9 to 12");
    expect((await seeSafety(home.father, {})).children).toMatchObject([{ name: "Son", band: "9_12" }]);
    expect(await safetyFor(db, (await personOf(db, home.aunt))!)).toBeNull();
    await hidden(setChoice(home.mother, { name: "age_band", person: home.id("Aunt"), value: "9_12" }));
  });

  it("notices when a child may need a grown-up", () => {
    expect(soundsWorried("my uncle hits me")).toBe(true);
    expect(soundsWorried("the ball hits the wall")).toBe(false);
  });

  it('tells only the people who run the home that something felt wrong', async () => {
    await reportWrong(home.son, { words: "This scared me" });
    await hidden(openReports(home.aunt, {}));
    const [report] = await openReports(home.father, {});
    expect(report).toMatchObject({ by: "Son", words: "This scared me" });
    await closeReport(home.father, { id: report!.id });
    expect(await openReports(home.mother, {})).toEqual([]);
  });

  it("hands a device to a child, who can't leave or sign in elsewhere", async () => {
    const { db } = home.connection;
    const mine = (await childDevices(home.father, {})).find((each) => each.thisOne)!;
    await setChildMode(home.father, { device: mine.id, child: home.id("Son") });
    expect(await personOf(db, home.father)).toMatchObject({ name: "Son", childMode: true });
    await hidden(setChildMode(home.father, { device: mine.id, child: null }));
    await hidden(makeLink(home.father, { person: home.id("Son") }));
    await hidden(seePlans(home.father, {}));
    await setChildMode(home.mother, { device: mine.id, child: null });
    expect(await personOf(db, home.father)).toMatchObject({ name: "Father", childMode: false });
  });

  it("lets someone lower the spending, never raise it past what is allowed", async () => {
    await setChoice(home.mother, { name: "monthly_spend", person: null, value: 2 });
    expect(await chosen(home.connection.db, (await personOf(home.connection.db, home.mother))!.household.id, "monthly_spend")).toBe(2);
    await expect(setChoice(home.mother, { name: "monthly_spend", person: null, value: -1 })).rejects.toThrow();
  });
});

describe("a backup", () => {
  it("knows every table", async () => {
    const files = globSync("server/**/tables.ts").map((file) => readFileSync(file, "utf8"));
    const found = files.flatMap((text) => [...text.matchAll(/pgTable\(\s*"(\w+)"/g)].map((each) => each[1]!));
    expect(backedUp().map((each) => each.name).sort()).toEqual(found.sort());
  });

  it("can be read by nobody, and puts the whole home back somewhere empty", async () => {
    await hidden(startBackup(home.aunt, {}));
    const lines: string[] = [];
    for await (const line of backupLines()) lines.push(line);
    expect(lines.join("")).not.toMatch(/Mother|watch|insurance/);
    const again = async function* (some: string[]) { yield* some; };
    const empty = await emptyDatabase();
    try {
      await expect(restore(empty.db, again(lines.slice(0, -1)))).rejects.toThrow("cut off");
      const { records } = await restore(empty.db, again(lines));
      expect(records).toBeGreaterThan(20);
      await expect(restore(empty.db, again(lines))).rejects.toThrow("already has people");
      expect(await empty.db.select().from(planRecords)).toHaveLength((await home.connection.db.select().from(planRecords)).length);
    } finally {
      await empty.close();
    }
  }, 60_000);
});
