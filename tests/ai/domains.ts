/**
 * Representative requests from each domain, straight through the request loop with the real AI, each
 * several times. Counts what the plan asks for: full passes, first-time passes, Autofix repairs, second
 * tries, refusals by code, and "do" answers built from the tools. Nothing is claimed from stand-ins.
 * Usage: npm run test:ai:domains -- [runs]
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { ask, type Trace } from "@/agent/run";
import { testSpent } from "@/server/jobs/test-budget";
import { createHousehold, openSession, signIn, type Session } from "@/server/people";
import { connect, setConnection } from "@/server/platform/database";
import { addEvent } from "@/server/records/events";
import { createMoneyBook } from "@/server/records/expenses";
import { addItem, createList } from "@/server/records/lists";
import { addMedicine } from "@/server/records/medicines";
import { createTaskList } from "@/server/records/tasks";
import { creationActions } from "@/server/records/creations";
import { componentsIn } from "@/server/programs/check";
import { isLegacy } from "@/components/registry";
import type { AskEvent } from "@/shared/programs";

const runs = Number(process.argv[2] ?? 2);
const requests: { domain: string; words: string; as?: "carer" }[] = [
  { domain: "lists", words: "What's left on the shopping list? Let me tick things off" },
  { domain: "expenses", words: "Our bills this month, one card for each, with who pays" },
  { domain: "expenses", words: "How much have we spent this month? Let me switch to this year" },
  { domain: "tasks", words: "Who does which chore this week, and who could step in" },
  { domain: "events", words: "What's coming up in the next month, and how soon" },
  { domain: "medicines", words: "My medicines today, with taken and skipped", as: "carer" },
  { domain: "information", words: "Who to call in an emergency" },
  { domain: "information", words: "What we know about each other: doctor and allergies" },
  { domain: "dreams", words: "Our dream of a trip to the mountains, with how far along we are" },
  { domain: "family-life: money", words: "The family's money as a whole: what comes in, what goes out and what's left" },
  { domain: "family-life: rota", words: "A care rota: who does what at home and who can step in" },
  { domain: "do", words: "Add bread to the shopping list" },
  { domain: "do", words: "Spent 450 on vegetables today" },
];

const connection = await connect("memory://");
await connection.migrate();
setConnection(connection);
const { db } = connection;
const folder = `.data/ai-runs/domains-${new Date().toISOString().slice(0, 19).replaceAll(":", "-")}`;
mkdirSync(folder, { recursive: true });
const before = testSpent();

async function home() {
  const made = await createHousehold(db, {
    name: "Domains", currency: "INR", timeZone: "Asia/Kolkata",
    people: [{ name: "Asha", role: "owner" }, { name: "Dev", role: "owner_delegate" }, { name: "Kiran", role: "child" }, { name: "Nanaji", role: "grandparent" }],
  });
  const session = async (at: number): Promise<Session> => (await openSession(db, (await signIn(db, made.people[at]!.id, "Test")).secret))!;
  const [asha, nanaji] = [await session(0), await session(3)];
  const id = (at: number) => made.people[at]!.id;
  const everyone = [{ person: "everyone" as const, can: "add" as const }];
  const list = await createList(asha, { name: "Shopping", share_with: everyone });
  for (const name of ["Milk", "Rice"]) await addItem(asha, { list: list.id, name });
  const today = new Date().toISOString().slice(0, 10);
  await createMoneyBook(asha, { name: "Home", share_with: [{ person: id(1), can: "change" }], entries: [{ kind: "bill", name: "Rent", amount: 22000, category: "Home", date: today, paid_by: id(1) }, { kind: "spending", name: "Groceries", amount: 3500, category: "Food", date: today, paid_by: id(0) }] });
  await createTaskList(asha, { name: "Chores", share_with: everyone, tasks: [{ name: "Water the plants", person: id(2), due: today, repeats: { every: "week" } }] });
  await addEvent(asha, { name: "School play", date: today, share_with: everyone });
  await addMedicine(nanaji, { name: "Amlodipine", dose: "As written on the box", times: ["08:00"], share_with: [{ person: id(0), can: "change" }] });
  await creationActions.contact.make(asha, { name: "Ambulance", details: { phone: "108", what_for: "Any emergency", emergency: 1 }, share_with: everyone.map((each) => ({ ...each, can: "see" as const })) });
  return { asha, nanaji };
}

type Result = { ok: boolean; first: boolean; repaired: boolean; secondTry: boolean; did: boolean; codes: string[]; legacy: string[]; error?: string };

async function one(request: (typeof requests)[number], run: number): Promise<Result> {
  const { asha, nanaji } = await home();
  const traces: Trace[] = [];
  const events: AskEvent[] = [];
  const saved = await ask(request.as === "carer" ? nanaji : asha, { request: request.words }, { onTrace: (each) => void traces.push(each), send: (event) => void events.push(event) });
  const trace = traces.at(-1);
  const did = events.some((event) => event.type === "did");
  const failed = events.find((event) => event.type === "failed") as Extract<AskEvent, { type: "failed" }> | undefined;
  const result: Result = {
    ok: Boolean(saved) || did,
    first: Boolean(saved) && !trace?.firstProblems.length && !trace?.secondTry,
    repaired: Boolean(trace?.repaired),
    secondTry: Boolean(trace?.secondTry),
    did,
    codes: [...new Set([...(trace?.firstProblems ?? []), ...(trace?.finalProblems ?? [])].map((each) => each.code))],
    legacy: saved ? [...componentsIn(saved.source)].filter(isLegacy) : [],
    error: failed ? `${failed.message} ${failed.details.join(" ")}` : trace?.error,
  };
  writeFileSync(`${folder}/${request.words.replace(/\W+/g, "-").slice(0, 40)}-${run}.json`, JSON.stringify({ request, result, saved: saved?.source, events: events.filter((each) => each.type !== "preview"), trace }, null, 2));
  return result;
}

let passed = 0;
const allCodes = new Map<string, number>();
for (const request of requests) {
  const results = await Promise.all(Array.from({ length: runs }, (_, run) => one(request, run + 1)));
  const count = (test: (each: Result) => boolean) => results.filter(test).length;
  passed += count((each) => each.ok);
  for (const each of results) for (const code of each.codes) allCodes.set(code, (allCodes.get(code) ?? 0) + 1);
  console.log(`${count((each) => each.ok)}/${runs} (first ${count((each) => each.first)}, repaired ${count((each) => each.repaired)}, second try ${count((each) => each.secondTry)}${request.domain === "do" ? `, done by the app's card ${count((each) => each.did)}` : ""})  [${request.domain}] ${request.words}`);
  for (const each of results.filter((one) => one.legacy.length)) console.log(`     LEGACY IN A NEW PROGRAM: ${each.legacy.join(", ")}`);
  for (const error of new Set(results.filter((each) => !each.ok).map((each) => `${each.codes.join(", ")} ${each.error ?? ""}`.slice(0, 300)))) console.log(`     ${error}`);
}
console.log(`\nPassed ${passed}/${runs * requests.length}. Problems seen, by code: ${[...allCodes].sort((a, b) => b[1] - a[1]).map(([code, n]) => `${code} ${n}`).join(", ") || "none"}.`);
console.log(`Spent $${(testSpent() - before).toFixed(4)} now, $${testSpent().toFixed(4)} in all. Answers are in ${folder}`);
await connection.close();
