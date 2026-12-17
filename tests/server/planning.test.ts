import { globSync, readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { toolNamesToOpen, toolsFor } from "@/agent/tools";
import { backedUp, backupLines, restore, startBackup } from "@/server/backup";
import { checksOf, disputesIn, lookAhead, loopsIn, pictureOf, sentenceFor, since } from "@/server/engines/plan";
import { personOf } from "@/server/people";
import { childDevices, makeLink, setChildMode } from "@/server/people/manage";
import { featuresFor } from "@/server/permissions/guard";
import { seeFeatures } from "@/server/permissions/settings";
import { creationActions } from "@/server/records/creations";
import { createMoneyBook } from "@/server/records/expenses";
import { addDecision, answerPlan, bringBackDecision, changeDecision, convertEarlierPlans, joinInPlan, keepLook, lookInPlan, removeDecision, seePlan, setPlanLevel } from "@/server/records/planning";
import { planLevels, planLooks, planRecords } from "@/server/records/planning/tables";
import { jobs } from "@/server/jobs/tables";
import { savedRequests } from "@/server/permissions/tables";
import { seal } from "@/server/platform/secrets";
import { startPrivateJob } from "@/server/jobs";
import { blockedIn, chosen, closeReport, openReports, reportWrong, safetyFor, seeSafety, setChoice, soundsWorried } from "@/server/safety";
import { find } from "@/server/search";
import { decisionShape, type Decision, type Kept, type PlanFacts, type PlanThing } from "@/shared/planning";
import { emptyDatabase, freshHome, type TestHome } from "./home";

let home: TestHome;
beforeAll(async () => void (home = await freshHome()));
afterAll(() => home.connection.close());
const hidden = (work: Promise<unknown>) => expect(work).rejects.toThrow("not_found");
const others = () => [home.aunt, home.son, home.grandfather];

describe("private planning", () => {
  it("can't be used or noticed by anyone but the Owner and OwnerDelegate", async () => {
    const { id } = await addDecision(home.mother, { decision: { kind: "wish", words: "Play old songs" } });
    for (const other of others()) {
      await hidden(seePlan(other, {}));
      await hidden(addDecision(other, { decision: { kind: "wish", words: "X" } }));
      await hidden(joinInPlan(other, { one: home.id("Mother"), other: home.id("Son") }));
      await hidden(answerPlan(other, { key: "executor", answer: { person: home.id("Aunt") } }));
      await hidden(changeDecision(other, { id, only_me: true }));
      await hidden(removeDecision(other, { id }));
      await hidden(setPlanLevel(other, { id, level: 2 }));
      await hidden(lookInPlan(other, { person: home.id("Mother"), situation: "died" }));
      await hidden(keepLook(other, { person: home.id("Mother"), situation: "died" }));
      await hidden(startPrivateJob(other, { id: crypto.randomUUID() }));
      const person = (await personOf(home.connection.db, other))!;
      const seen = JSON.stringify([
        await featuresFor(home.connection.db, person), await toolsFor(home.connection.db, person, "screen"), await toolsFor(home.connection.db, person, "agent"),
        await toolNamesToOpen(home.connection.db, person), await find(other, { words: "old songs" }),
      ]);
      expect(seen).not.toMatch(/planning|old songs|what_if|look_in_plan|KeepKeepsake|KeepRecipe|PlanHome|GapCard/i);
    }
    expect((await seeFeatures(home.mother, {})).find((each) => each.id === "planning")!.people.map((each) => each.name)).toEqual(["Father"]);
    expect((await seePlan(home.father, {})).decisions).toMatchObject([{ said: "Play old songs", settled: "Wish" }]);
  });

  it("is named in no library, tool or feed that anyone else's browser or prompt gets", () => {
    const parts = Object.keys((JSON.parse(readFileSync("components/generated/plan.spec.json", "utf8")) as { components: object }).components);
    for (const file of globSync("components/generated/*.spec.json").filter((each) => !each.includes("plan.spec"))) {
      const names = Object.keys((JSON.parse(readFileSync(file, "utf8")) as { components: object }).components);
      expect(names.filter((each) => parts.includes(each))).toEqual([]);
    }
    // Only its own page may load its parts.
    const loads = globSync("{app,components,agent,server,shared}/**/*.{ts,tsx}").map((file) => file.replaceAll("\\", "/")).filter((file) => /components\/plan\//.test(readFileSync(file, "utf8")) && !file.startsWith("components/plan/"));
    expect(loads).toEqual(["app/(rooms)/more/planning/PlanScreen.tsx"]);
  });

  it("is never a form", () => {
    const files = [...globSync("components/plan/*.tsx"), "app/(rooms)/more/planning/PlanScreen.tsx"].map((file) => readFileSync(file, "utf8"));
    // One place to type, in the whole of it. The other input slides through time.
    expect(files.join("\n").match(/<textarea|<input|<select/g)).toEqual(["<input", "<textarea"]);
    expect(files.join("\n")).not.toMatch(/\brequired\b|>\s*Save\b|[Ss]tep \d|complete\b/);
  });

  it("keeps no word of it as plain text, in any table", async () => {
    await addDecision(home.mother, { decision: { kind: "acting", role: "health", who: { outside: "Auntie Zinnia" }, for: { person: home.id("Mother") }, decides: "Dr Quillfeather agrees" } }, { requestKey: crypto.randomUUID() });
    await answerPlan(home.mother, { key: `guardian:${home.id("Son")}`, answer: { outside: "Uncle Marmaduke" } }, { requestKey: crypto.randomUUID() });
    await keepLook(home.mother, { person: home.id("Mother"), situation: "died" });
    await startPrivateJob(home.mother, { id: crypto.randomUUID() });
    const { db } = home.connection;
    const everything = JSON.stringify(await Promise.all([planRecords, planLevels, planLooks, jobs].map((table) => db.select().from(table))));
    expect(everything).not.toMatch(/old songs|Zinnia|Quillfeather|Marmaduke/);
    const key = crypto.randomUUID();
    const pressed = await answerPlan(home.mother, { key: "executor", answer: { outside: "Cousin Zinnia" } }, { requestKey: key });
    // The same press arriving twice gets the same answer, and decides nothing twice.
    expect(await answerPlan(home.mother, { key: "executor", answer: { outside: "Cousin Zinnia" } }, { requestKey: key })).toEqual(pressed);
    // What a press answered is kept for two days, so it never holds what was decided either.
    const answers = await db.select().from(savedRequests);
    expect(JSON.stringify(answers)).not.toMatch(/Zinnia|Quillfeather|Marmaduke/);
    await removeDecision(home.mother, { id: pressed.id });
  });

  it("keeps the two people's private words apart, and says only that there is something", async () => {
    const { id } = await addDecision(home.mother, { decision: { kind: "wish", words: "I hope he marries again" }, only_me: true });
    const his = await seePlan(home.father, {});
    expect(JSON.stringify(his)).not.toContain("marries");
    expect(his.alsoPrivate).toEqual(["Mother"]);
    await hidden(removeDecision(home.father, { id }));
    await hidden(changeDecision(home.father, { id, only_me: false }));
    await hidden(setPlanLevel(home.father, { id, level: 2 }));
    // And the same the other way round.
    const { id: hers } = await addDecision(home.father, { decision: { kind: "wish", words: "Scatter me at sea" }, only_me: true });
    expect(JSON.stringify(await seePlan(home.mother, {}))).not.toContain("at sea");
    await changeDecision(home.father, { id: hers, only_me: false });
    expect((await seePlan(home.mother, {})).decisions.map((each) => each.said)).toContain("Scatter me at sea");
    // Someone's own words are only theirs to change.
    await expect(changeDecision(home.mother, { id: hers, decision: { kind: "wish", words: "Something else" } })).rejects.toThrow("own words");
  });

  it("is already full the first time, from everyday records, and joining by hand decides", async () => {
    const both = [{ person: home.id("Father"), can: "see" as const }];
    const watch = await creationActions.object.make(home.mother, { name: "The watch", details: { came_from: "Grandfather" }, share_with: both });
    const first = await seePlan(home.mother, {});
    expect(first.nodes.find((each) => each.id === watch.id)).toMatchObject({ name: "The watch", sort: "object", lines: [["From", "Grandfather"]] });
    const made = await joinInPlan(home.mother, { one: home.id("Son"), other: watch.id });
    expect(made.said).toBe("The watch passes to Son.");
    const held = (await seePlan(home.mother, {})).checks.find((each) => each.key === `held:${made.id}`)!;
    const answered = await answerPlan(home.mother, { key: held.key, answer: { person: home.id("Father") } });
    expect(answered.said).toBe("The watch passes to Son. Father keeps it until Son is 18.");
    // Undo puts it back exactly as it was.
    await changeDecision(home.mother, { id: made.id, decision: (answered as { was: Decision }).was });
    expect((await seePlan(home.mother, {})).decisions.find((each) => each.id === made.id)!.said).toBe("The watch passes to Son.");
    // Joining it to someone else changes the answer. It doesn't make a second one.
    await joinInPlan(home.mother, { one: watch.id, other: home.id("Aunt") });
    expect((await seePlan(home.mother, {})).decisions.filter((each) => each.kind === "passing")).toMatchObject([{ id: made.id, said: "The watch passes to Aunt.", disputed: null }]);
    // The other person's different answer stands beside it. Neither wins.
    await joinInPlan(home.father, { one: watch.id, other: home.id("Son") });
    expect((await seePlan(home.mother, {})).decisions.filter((each) => each.kind === "passing").map((each) => each.disputed !== null)).toEqual([true, true]);
    await removeDecision(home.mother, { id: made.id });
    expect((await seePlan(home.mother, {})).decisions.filter((each) => each.kind === "passing")).toMatchObject([{ disputed: null }]);
    await bringBackDecision(home.mother, { id: made.id });
    await expect(joinInPlan(home.mother, { one: home.id("Mother"), other: home.id("Father") })).rejects.toThrow("don't go together");
  });

  it("never shows, or lets anyone point at, what they may not see", async () => {
    const secret = await creationActions.object.make(home.mother, { name: "The hidden ring", details: {} });
    const { id } = await addDecision(home.mother, { decision: { kind: "passing", things: [secret.id], to: [{ person: home.id("Aunt") }] } });
    const his = await seePlan(home.father, {});
    expect(JSON.stringify(his)).not.toContain("hidden ring");
    expect(his.decisions.find((each) => each.id === id)!.said).toBe("Something not shown passes to Aunt.");
    await hidden(addDecision(home.father, { decision: { kind: "passing", things: [secret.id], to: [{ person: home.id("Son") }] } }));
    await hidden(addDecision(home.mother, { decision: { kind: "passing", things: [secret.id], to: [{ person: crypto.randomUUID() }] } }));
    await removeDecision(home.mother, { id });
  });

  it("moves up one level at a time, by pressing a paper and a person that are already written down", async () => {
    const { id } = await addDecision(home.mother, { decision: { kind: "acting", role: "executor", who: { person: home.id("Aunt") } } });
    const paper = await creationActions.document_record.make(home.mother, { name: "The will", details: { type: "will", who_knows: [home.id("Mother")] } });
    await expect(setPlanLevel(home.mother, { id, level: 4, paper: paper.id })).rejects.toThrow("one step");
    await setPlanLevel(home.mother, { id, level: 2 });
    await setPlanLevel(home.mother, { id, level: 3 });
    await expect(setPlanLevel(home.mother, { id, level: 4 })).rejects.toThrow("signed paper");
    await expect(setPlanLevel(home.mother, { id, level: 4, paper: paper.id })).rejects.toThrow("where The will is kept");
    await creationActions.document_record.change(home.mother, { id: paper.id, details: { kept_at: "The bank", signed: "2 January 2026" } });
    await setPlanLevel(home.mother, { id, level: 4, paper: paper.id });
    const lawyer = await creationActions.contact.make(home.mother, { name: "Ms Shah", details: { phone: "1", what_for: "Lawyer", professional: true } });
    await setPlanLevel(home.mother, { id, level: 5, reviewer: lawyer.id });
    const settled = async () => (await seePlan(home.mother, {})).decisions.find((each) => each.id === id)!.settled;
    expect(await settled()).toBe("Reviewed by Ms Shah, Today — recorded by the member");
    await setPlanLevel(home.father, { id, level: 1 });
    expect(await settled()).toBe("Wish");
  });

  it("reads and converts what was kept in six parts, with every word", async () => {
    const { db } = home.connection;
    const [{ householdId, madeBy }] = (await db.select().from(planRecords)) as [typeof planRecords.$inferSelect];
    const old = (part: "keepsake" | "role" | "paper" | "wish", said: object, about: object = {}) => db.insert(planRecords).values({ part: part as never, sealed: seal(said), householdId, madeBy, ...about }).returning({ id: planRecords.id });
    const thing = (await creationActions.object.make(home.mother, { name: "The lamp", details: {} })).id;
    const made = [await old("keepsake", { title: "The lamp", person: home.id("Son"), words: "He always read by it" }, { aboutThing: thing }), await old("role", { title: "A guardian", role: "guardian", outside: "Nina", agreed: "yes" }), await old("paper", { title: "House papers", kept_at: "the bank", words: "Ask for Mr Rao" })].map(([row]) => row!.id);
    const read = async () => Object.fromEntries((await seePlan(home.mother, {})).decisions.filter((each) => made.includes(each.id)).map((each) => [each.id, each.said]));
    const before = await read();
    expect(before).toEqual({ [made[0]!]: "The lamp passes to Son.", [made[1]!]: "Nina looks after the children.", [made[2]!]: "House papers. Ask for Mr Rao. It is kept at the bank." });
    expect((await convertEarlierPlans(db)).converted).toBeGreaterThanOrEqual(3);
    expect(await read()).toEqual(before);
    expect((await seePlan(home.mother, {})).decisions.find((each) => each.id === made[0])).toMatchObject({ kind: "passing", note: "He always read by it" });
    expect(await convertEarlierPlans(db)).toEqual({ converted: 0 });
    for (const id of made) await removeDecision(home.mother, { id });
  });

  it("looks ahead only when asked, the same each time, and says what a fix changed", async () => {
    const ask = { person: home.id("Mother"), situation: "died" } as const;
    const { id } = await creationActions.document_record.make(home.mother, { name: "Car insurance", details: { type: "insurance", who_knows: [home.id("Mother")] } });
    await createMoneyBook(home.mother, { name: "Home", entries: [{ kind: "income", name: "Pay", amount: 90000, repeats: { every: "month" }, paid_by: home.id("Mother") }, { kind: "bill", name: "Rent", amount: 30000, repeats: { every: "month" }, paid_by: home.id("Mother") }] });
    const first = await lookInPlan(home.mother, ask);
    expect(await lookInPlan(home.mother, ask)).toEqual(first);
    const open = (look: { items: { state: string; what: string }[] }) => look.items.filter((each) => each.state === "open").map((each) => each.what);
    expect(open(first)).toEqual(expect.arrayContaining(["Car insurance", "Rent"]));
    expect(first.items.find((each) => each.what === "Rent")).toMatchObject({ source: "inferred" });
    expect(first.money).toMatchObject({ incomeNow: 90000, incomeThen: 0, spending: 30000 });
    // Settled there and then, in the planner only. The paper itself says nothing of it.
    await answerPlan(home.mother, { key: `told:${id}`, answer: { person: home.id("Father") } });
    const after = await lookInPlan(home.mother, { ...ask, before: first });
    expect(after.since!.solved).toEqual(["Car insurance"]);
    expect((await creationActions.document_record.open(home.mother, { id }) as unknown as { who_knows: string[] }).who_knows).toEqual([home.id("Mother")]);
    // Father can't see her private records, so they don't appear for him, or hint that they are there.
    expect(JSON.stringify(await lookInPlan(home.father, ask))).not.toMatch(/Rent|Car insurance/);
    // One that was kept is compared with next time, and only for whoever kept it.
    await keepLook(home.mother, ask);
    await answerPlan(home.mother, { key: after.items.find((each) => each.what === "Rent")!.key, answer: { person: home.id("Father") } });
    expect((await lookInPlan(home.mother, ask)).since).toMatchObject({ on: "Today", solved: ["Rent"] });
    expect((await lookInPlan(home.father, ask)).keptOn).toBeNull();
  });
});

/* The calculation by itself. */
const at = { onlyMe: false, mine: true, by: "Mother", byId: "m", level: 1, version: 1, settled: "Wish", changed: "2026-01-01", disputed: null } as const;
const facts = (change: Partial<PlanFacts> = {}): PlanFacts => ({
  today: "2026-06-10", reviewers: [], things: [], duties: [], money: null, changes: [],
  people: [{ id: "m", name: "Mother", role: "owner", age: null }, { id: "f", name: "Father", role: "owner_delegate", age: null }, { id: "g", name: "Grandfather", role: "grandparent", age: null }, { id: "s", name: "Son", role: "child", age: 9 }], ...change,
});
const kept = (given: PlanFacts, id: string, decision: Decision, more: Partial<Kept> = {}) => ({ ...decision, ...at, id, said: sentenceFor(given, decision), ...more }) as Kept;
const care = (what: string, forId: string, doneId: string | null, standId: string | null = null, howOften = "Every weekday"): PlanFacts["duties"][number] => ({ key: what, kind: "care", what, forId, forWhom: "", doneId, standId, howOften, next: null, source: "recorded", amount: null });
const thing = (id: string, more: Partial<PlanThing> = {}): PlanThing => ({ id, sort: "object", name: id, photo: null, holders: [], passesItself: false, named: null, knownBy: null, expires: null, checked: null, lines: [], ...more });
const openIn = (look: ReturnType<typeof lookAhead>) => look.items.filter((each) => each.state === "open").map((each) => [each.what, each.stage, each.why]);

describe("what if someone couldn't be there", () => {
  it("finds what is left without anyone, when it would first be missed, and why", () => {
    const given = facts({ duties: [care("School run", "s", "m"), care("Dinner", "s", "m", "f"), care("Bedtime", "s", "m", "s", "Every week")] });
    const look = lookAhead(given, [], "m", "away");
    expect(openIn(look)).toEqual([["School run", "tomorrow", "Only Mother does this."], ["Bedtime", "week", "Son is down to step in, but couldn't on their own."]]);
    expect(look.items.find((each) => each.what === "Dinner")).toMatchObject({ state: "moves", to: "Father" });
    const bill = { ...care("Rent", "s", "m", null, ""), kind: "bill" as const, forId: null };
    const stage = (next: string) => lookAhead(facts({ duties: [{ ...bill, next }] }), [], "m", "away").items[0]!.stage;
    expect([stage("2026-06-11"), stage("2026-06-15"), stage("2026-07-01"), stage("2026-12-01")]).toEqual(["tomorrow", "week", "month", "later"]);
  });

  it("shows two people who rely on each other as a loop, and still finishes", () => {
    const given = facts({ duties: [care("Medicine", "g", "f"), care("Rides", "f", "g"), care("School run", "s", "m", "g")] });
    expect(loopsIn(given).map((loop) => [...loop].sort())).toEqual([["f", "g"]]);
    expect(openIn(lookAhead(given, [], "m", "unable")).map(([what]) => what)).toEqual(["Mother's money"]);
    const without = facts({ duties: [care("Medicine", "g", "f"), care("School run", "s", "f", "g")] });
    expect(openIn(lookAhead(without, [], "f", "away")).map(([what]) => what)).toEqual(["Medicine", "School run"]);
  });

  it("stops income for someone unable to act, unless whoever was named may begin", () => {
    const given = facts({ money: { income: [{ name: "Pay", by: "m", amount: 80000 }, { name: "Pay", by: "f", amount: 50000 }], spending: 60000, savings: 45000 } });
    expect(lookAhead(given, [], "m", "died").money).toMatchObject({ incomeThen: 50000, left: -10000, months: 4 });
    expect(lookAhead(given, [], "m", "away").money).toMatchObject({ incomeThen: 130000, months: null });
    expect(lookAhead(given, [], "m", "unable").money).toMatchObject({ incomeThen: 50000 });
    const acts = { kind: "acting", role: "money", who: { person: "f" }, for: { person: "m" } } as Decision;
    const unsaid = lookAhead(given, [kept(given, "a", acts)], "m", "unable");
    expect(unsaid.money).toMatchObject({ incomeThen: 50000 });
    expect(unsaid.unsure).toContain("Nobody is down to say when Mother is unable to act");
    const said = lookAhead(given, [kept(given, "a", { ...acts, decides: "Dr Shah and Father agree" } as Decision)], "m", "unable");
    expect(said.money).toMatchObject({ incomeThen: 130000 });
    expect(said.unsure).toContain("only when Dr Shah and Father agree");
  });

  it("follows what passes by itself, what is named, what was decided and what wasn't", () => {
    const given = facts({ things: [thing("flat", { sort: "property", holders: ["m", "f"], passesItself: true }), thing("savings", { sort: "account", holders: ["m"], named: "Nina", knownBy: ["m", "f"] }), thing("watch"), thing("piano", { sort: "property", holders: ["m"] }), thing("his car", { sort: "property", holders: ["f"] })] });
    const watch = kept(given, "w", { kind: "passing", things: ["watch"], to: [{ person: "s" }], held_by: { person: "f" }, until_age: 18 });
    const ends = (rows: Kept[]) => Object.fromEntries(lookAhead(given, rows, "m", "died").items.filter((each) => each.key.startsWith("gives")).map((each) => [each.what, each.to]));
    expect(ends([watch])).toEqual({ flat: "Father", savings: "Nina", watch: "Son", piano: null });
    expect(ends([watch, kept(given, "r", { kind: "passing", things: [], rest: true, to: [{ person: "f" }] })])).toMatchObject({ piano: "Father", watch: "Son" });
  });

  it("says what was solved, left and new", () => {
    const before = lookAhead(facts({ duties: [care("A", "s", "m"), care("B", "s", "m")] }), [], "m", "away");
    const after = lookAhead(facts({ duties: [care("A", "s", "m", "f"), care("B", "s", "m"), care("C", "s", "m")] }), [], "m", "away");
    expect(since(before, after)).toMatchObject({ solved: ["A"], left: ["B"], added: ["C"] });
  });
});

describe("what would be good to settle", () => {
  it("asks for what settles most first, and stops asking once it is answered", () => {
    const given = facts({ things: [thing("watch"), thing("ring"), thing("lamp")] });
    const keys = (rows: Kept[]) => checksOf(given, rows, "m").map((each) => each.key);
    expect(keys([]).slice(0, 2)).toEqual(["guardian:s", "executor"]);
    expect(keys([])).toContain("rest");
    const rows = [kept(given, "g", { kind: "acting", role: "guardian", who: { outside: "Nina" }, for: { person: "s" }, agreed: "no" }), kept(given, "r", { kind: "passing", things: [], rest: true, to: [{ person: "f" }] })];
    expect(keys(rows)).toContain("no:g");
    expect(keys(rows).filter((key) => /^(guardian|rest|gives)/.test(key))).toEqual([]);
  });

  it("notices answers that don't agree with a name on the account, or with joint names", () => {
    const given = facts({ things: [thing("savings", { sort: "account", named: "Nina" }), thing("flat", { sort: "property", holders: ["m", "f"], passesItself: true })] });
    const rows = [kept(given, "a", { kind: "passing", things: ["savings"], to: [{ person: "s" }] }), kept(given, "b", { kind: "passing", things: ["flat"], to: [{ person: "s" }] }), kept(given, "c", { kind: "passing", things: ["savings"], to: [{ outside: "Nina" }] })];
    const found = disputesIn(given, rows);
    expect(found.get("a")).toContain("Nina is named on savings itself");
    expect(found.get("b")).toContain("passes to the other holder by itself");
  });

  it("draws every decision from both sides, and refuses what isn't one of the three kinds", () => {
    const given = facts({ things: [thing("watch")] });
    const { lines } = pictureOf(given, [kept(given, "w", { kind: "passing", things: ["watch"], to: [{ person: "s" }], held_by: { person: "f" }, until_age: 18 })]);
    expect(lines).toMatchObject([{ from: "watch", to: "s", forward: "receives it", decision: "w" }, { from: "f", to: "watch", back: "keeps it until 18" }]);
    expect(decisionShape.safeParse({ kind: "passing", things: [], to: [] }).success).toBe(false);
    expect(decisionShape.safeParse({ kind: "wish", words: "x", password: "y" }).success).toBe(false);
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
    await hidden(seePlan(home.father, {}));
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
