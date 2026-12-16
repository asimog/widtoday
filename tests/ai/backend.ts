/**
 * Tries the backend against the real services: what requests mean, the records the AI makes, web
 * search and PubChem. It looks at records, not at screens. Usage: npm run test:ai:backend
 */
import { eq, isNotNull } from "drizzle-orm";
import { gather } from "@/agent/context";
import { failureFrom } from "@/agent/failures";
import { ask } from "@/agent/run";
import { understand } from "@/agent/understand";
import { spendFromTestBudget, testSpent } from "@/server/jobs/test-budget";
import { createHousehold, openSession, signIn, type Session } from "@/server/people";
import { chooseModel, costOf } from "@/server/platform/models";
import { connect, setConnection } from "@/server/platform/database";
import { saveNewModule } from "@/server/programs";
import { checkModule } from "@/server/programs/check";
import { recipes } from "@/agent/recipes";
import { shares, things } from "@/server/permissions/tables";
import { eventsIn } from "@/server/records/events";
import { entriesOfBook, moneySummary, myMoneyBooks } from "@/server/records/expenses";
import { lookUpFact } from "@/server/records/facts";
import { myStories } from "@/server/records/stories";
import { stories } from "@/server/records/stories/tables";
import { myTaskLists, tasksOfList } from "@/server/records/tasks";
import { lookUp } from "@/server/search/web";

const connection = await connect("memory://");
await connection.migrate();
setConnection(connection);
const { db } = connection;
const before = testSpent();

async function family() {
  const home = await createHousehold(db, {
    name: "Backend", currency: "INR", timeZone: "Asia/Kolkata",
    people: [{ name: "Emma", role: "owner" }, { name: "Raj", role: "owner_delegate" }, { name: "Aarav", role: "child" }, { name: "Grandpa", role: "grandparent" }],
  });
  const session = async (name: string) =>
    (await openSession(db, (await signIn(db, home.people.find((each) => each.name === name)!.id, "Test")).secret))!;
  return { emma: await session("Emma"), raj: await session("Raj"), aarav: await session("Aarav") };
}
let wrong = 0;
const say = (ok: boolean, words: string) => {
  if (!ok) wrong++;
  console.log(`${ok ? "ok   " : "WRONG"} ${words}`);
};

console.log("What requests mean (3 tries each)");
const { emma } = await family();
for (const title of ["Groceries", "Watering the plants", "This week's chores"]) {
  const source = recipes.find((recipe) => recipe.feature === null)!.program.replace("Saving for a bicycle", title);
  const { program } = await checkModule(source, { tools: [], mayUse: async () => true, trackerFields: new Map(), hiddenWords: [] });
  await saveNewModule(emma, { program: program!, shareWith: [] });
}
const all = await gather(emma);
const titleOf = (id: string | undefined) => all.family.modules.find((each) => each.id === id)?.title;
const meanings: [string, string, { module?: string; feature?: string; person?: string; similar?: boolean }][] = [
  ["Make a chore list where Aarav feeds the cat", "make", { feature: "tasks" }],
  ["Track our expenses together", "make", { feature: "expenses" }],
  ["When is everyone's birthday?", "make", { feature: "events" }],
  ["Tell me a story about a whale who is afraid of water", "make", { feature: "stories" }],
  ["Show me a water molecule", "make", { feature: "science" }],
  ["Add the total to the plants one", "change", { module: "Watering the plants" }],
  ["Show me the groceries", "open", { module: "Groceries" }],
  ["Share the chores with Grandpa so he can add to them", "share", { module: "This week's chores", person: "add" }],
  ["Make a grocery list", "make", { similar: true }],
];
const fast = chooseModel("fast");
for (const [words, kind, { module: wanted, feature, person, similar }] of meanings) {
  const seen = [];
  for (let count = 0; count < 3; count++) {
    const { understood, usage } = await understand(words, all, fast, AbortSignal.timeout(60_000));
    spendFromTestBudget(costOf(fast.price, usage));
    const right =
      understood.kind === kind &&
      (!wanted || titleOf(understood.modules[0]) === wanted) &&
      (!feature || understood.features.includes(feature)) &&
      (!person || understood.people[0]?.can === person) &&
      (!similar || titleOf(understood.modules[0]) === "Groceries");
    seen.push(right ? null : `${understood.kind} ${understood.modules.map(titleOf)} ${understood.features} ${JSON.stringify(understood.people)}`);
  }
  const bad = seen.filter(Boolean);
  say(bad.length === 0, `${3 - bad.length}/3  ${words}${bad.length ? ` -> ${bad.join(" | ")}` : ""}`);
}

async function request(session: Session, words: string) {
  const told: string[] = [];
  const saved = await ask(session, { request: words }, {
    send: (event) => {
      if (event.type === "note" || event.type === "failed") told.push(event.message, ...(event.type === "failed" ? event.details : []));
      if (event.type === "choose" || event.type === "asked") told.push(`${event.type}: ${event.message}`);
    },
  });
  if (told.length) console.log(`      told: ${told.join(" / ")}`);
  return saved;
}

console.log("\nRecords the AI makes");
for (let run = 1; run <= 2; run++) {
  const home = await family();
  await request(home.emma, "A chore list: Aarav feeds the cat every day, Raj washes the car on Saturdays, and anyone can water the garden");
  const [list] = await myTaskLists(home.emma, {});
  const emmas = list ? await tasksOfList(home.emma, { list: list.id }) : [];
  const aaravs = list ? await tasksOfList(home.aarav, { list: list.id }).catch(() => []) : [];
  say(emmas.length === 3 && aaravs.length === 2 && !aaravs.some((row) => /car/i.test(row.name)), `chores: Emma sees ${emmas.map((row) => `${row.name} (${row.who}, ${row.repeats ?? "once"})`).join("; ")}. Aarav sees ${aaravs.map((row) => row.name).join("; ")}`);

  await request(home.emma, "Our monthly money, shared with Raj: he earns 95000, rent is 22000, school 12000, and we spent 14500 on groceries this month");
  const [book] = await myMoneyBooks(home.raj, {});
  const sums = book && (await moneySummary(home.raj, { book: book.id, period: "this_month" }));
  const rows = book ? await entriesOfBook(home.raj, { book: book.id, period: "this_month" }) : [];
  say(sums?.income === 95000 && sums.spent === 48500, `money: Raj sees ${JSON.stringify(sums)} from ${rows.map((row) => `${row.kind} ${row.name} ${row.repeats ?? "once"}`).join("; ")}`);

  await request(home.emma, "Put the school play on the calendar for everyone, 20 December 2026 at half past five in the evening");
  const events = await eventsIn(home.aarav, { period: "this_year" });
  say(events.length === 1 && events[0]!.date === "2026-12-20" && events[0]!.time === "17:30", `event: Aarav sees ${JSON.stringify(events.map(({ name, date, time }) => ({ name, date, time })))}`);

  await request(home.aarav, "Start a story with choices where I fly a spaceship and find a lost planet, with at least two endings");
  const [story] = await myStories(home.aarav, {});
  const [row] = story ? await db.select().from(stories).where(eq(stories.id, story.id)) : [];
  const parts = row?.shape?.parts ?? [];
  say(story?.kind === "playable" && parts.filter((part) => part.ending).length >= 2, `story: "${story?.title}", ${parts.length} parts, ${parts.filter((part) => part.ending).length} endings, ${Object.keys(row?.shape?.items ?? {}).length} items, can always be finished`);
}

console.log("\nJobs go to whoever the request names (8 tries)");
let given = 0;
for (let count = 0; count < 8; count++) {
  const home = await family();
  await request(home.emma, "A chore list: Aarav feeds the cat every day, Raj washes the car on Saturdays, and anyone can water the garden");
  const [list] = await myTaskLists(home.emma, {});
  const jobs = list ? await tasksOfList(home.emma, { list: list.id }) : [];
  const who = (about: RegExp) => jobs.find((row) => about.test(row.name))?.who;
  if (who(/cat/i) === "Aarav" && who(/car/i) === "Raj" && who(/garden/i) === "Anyone") given++;
}
say(given === 8, `${given}/8`);

console.log("\nNothing is shared unless the request says so (3 tries each)");
await db.delete(shares);
await db.update(things).set({ everyone: null });
for (const words of ["Track the books I read", "A list of films I want to see", "Start a story about a brave snail"]) {
  let shared = 0;
  for (let count = 0; count < 3; count++) {
    const home = await family();
    await request(home.emma, words);
    shared += (await db.select().from(things).where(isNotNull(things.everyone))).length + (await db.select().from(shares)).length;
    await db.delete(shares);
    await db.update(things).set({ everyone: null });
  }
  say(shared === 0, `${words}${shared ? `: shared ${shared} times` : ""}`);
}

console.log("\nOther services");
const tryIt = async (name: string, work: () => Promise<string>) => {
  try {
    say(true, `${name}: ${await work()}`);
  } catch (error) {
    const { message, details } = failureFrom(error);
    say(false, `${name}: ${message} ${details.join(" ")}`);
  }
};
const expected: [string, boolean, boolean?][] = [["water", true, true], ["caffeine", true, true], ["salt", true, false], ["not a real molecule", false]];
for (const [name, found, one] of expected) {
  await tryIt(`PubChem ${name}`, async () => {
    const fact = (await lookUpFact(emma, { kind: "molecule", name })) as Record<string, unknown>;
    if (fact.found !== found || fact.one_molecule !== one) throw new Error(`It said ${JSON.stringify({ found: fact.found, one_molecule: fact.one_molecule })}`);
    return JSON.stringify({ found: fact.found, formula: fact.formula, atoms: (fact.atoms as unknown[] | undefined)?.length, one_molecule: fact.one_molecule });
  });
}
await tryIt("Web search", async () => (await lookUp(emma, { query: "why is Mars red" })).map((each) => each.source).join(", "));

console.log(`\n${wrong ? `${wrong} wrong.` : "All right."} Spent $${(testSpent() - before).toFixed(4)} now, $${testSpent().toFixed(4)} in all.`);
await connection.close();
