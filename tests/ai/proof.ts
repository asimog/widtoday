/**
 * Runs the three requests everything else depends on, with the real AI, in a real browser.
 * Usage: npm run test:ai -- [runs] [only: list|track]
 */
import { spawn } from "node:child_process";
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { type BrowserContext, type Page } from "@playwright/test";
import { launchBrowser } from "@/tests/browser/launch";
import { eq } from "drizzle-orm";
import type { Trace } from "@/agent/run";
import { testSpent } from "@/server/jobs/test-budget";
import { createHousehold, signIn } from "@/server/people";
import { people } from "@/server/people/tables";
import { connect } from "@/server/platform/database";
import { listItems } from "@/server/records/lists/tables";
import { trackerEntries, trackers } from "@/server/records/trackers/tables";

const runs = Number(process.argv[2] ?? 5);
const only = process.argv[3];
const PORT = 3107;
const address = `http://localhost:${PORT}`;
const stamp = new Date().toISOString().slice(0, 19).replaceAll(":", "-");
const folder = path.resolve(".data/ai-runs", stamp);
const databaseFolder = path.join(folder, "db");
mkdirSync(folder, { recursive: true });

type Outcome = { proof: string; run: number; ok: boolean; why?: string; seconds: number; trace?: Trace };
const outcomes: Outcome[] = [];

type Home = { id: string; nora: string; kabir: string };

async function prepare(): Promise<Home[]> {
  const connection = await connect(databaseFolder);
  await connection.migrate();
  const homes: Home[] = [];
  for (let index = 0; index < runs; index++) {
    const home = await createHousehold(connection.db, {
      name: `Proof ${index + 1}`,
      currency: "INR",
      timeZone: "Asia/Kolkata",
      people: [
        { name: "Nora", role: "owner" },
        { name: "Kabir", role: "owner_delegate" },
        { name: "Leo", role: "child" },
      ],
    });
    const secret = async (name: string) =>
      (await signIn(connection.db, home.people.find((person) => person.name === name)!.id, "Proof")).secret;
    homes.push({ id: home.id, nora: await secret("Nora"), kabir: await secret("Kabir") });
  }
  await connection.close();
  return homes;
}

async function startServer() {
  const server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", String(PORT)], {
    env: { ...process.env, DATABASE_URL: databaseFolder, AI_RUNS_FOLDER: folder },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let log = "";
  for (const stream of [server.stdout, server.stderr]) stream.on("data", (data) => (log += data));
  for (let tries = 0; tries < 60; tries++) {
    if (await fetch(address).then((response) => response.ok).catch(() => false)) return { server, log: () => log };
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  server.kill();
  throw new Error(`The app didn't start.\n${log}`);
}

class Failed extends Error {}
function must(condition: unknown, why: string): asserts condition {
  if (!condition) throw new Failed(why);
}

const WAIT = 8000;
const visible = async (page: Page, text: string, why: string) =>
  must(await page.getByText(text).first().waitFor({ timeout: WAIT }).then(() => true, () => false), why);

/** Presses Ask or Change, then waits for the request to finish. Returns its job id. */
async function ask(page: Page, words: string, change = false): Promise<{ job: string; failed?: string }> {
  const reply = page.waitForResponse((response) => response.url().endsWith("/api/ask"), { timeout: 20_000 });
  await page.getByRole("button", { name: change ? /^Change / : "Ask", exact: !change }).first().click();
  await page.locator("dialog textarea").fill(words);
  await page.getByRole("button", { name: change ? "Change it" : "Make it" }).click();
  const events = (await (await reply).text()).trim().split("\n").map((line) => JSON.parse(line));
  const last = events.at(-1);
  return { job: events[0].id, failed: last.type === "failed" ? last.message : undefined };
}

async function attempt(proof: string, run: number, page: Page, work: (note: (job: string) => void) => Promise<void>) {
  const started = Date.now();
  let job: string | undefined;
  const outcome: Outcome = { proof, run, ok: true, seconds: 0 };
  try {
    await work((id) => (job = id));
  } catch (error) {
    outcome.ok = false;
    outcome.why = error instanceof Failed ? error.message : String(error).split("\n")[0];
  }
  outcome.seconds = Math.round((Date.now() - started) / 100) / 10;
  await page.screenshot({ path: path.join(folder, `${proof}-${run}.png`), fullPage: true }).catch(() => {});
  if (job) outcome.trace = JSON.parse(readFileSync(path.join(folder, `${job}.json`), "utf8"));
  outcomes.push(outcome);
  console.log(`${outcome.ok ? "PASS" : "FAIL"} ${proof} ${run} (${outcome.seconds}s)${outcome.why ? `: ${outcome.why}` : ""}`);
  return outcome.ok;
}

async function signedIn(open: () => Promise<BrowserContext>, secret: string) {
  const context = await open();
  await context.addCookies([{ name: "widtoday", value: secret, url: address, httpOnly: true }]);
  const page = await context.newPage();
  await page.goto(address);
  return page;
}

async function addToHome(page: Page) {
  await page.getByRole("button", { name: "Add to my home" }).click();
  await page.getByRole("button", { name: "Add to my home" }).waitFor({ state: "detached", timeout: WAIT });
}

/** Fills each box by its kind, then presses the module's main button. */
async function fillAndSave(page: Page, words: string) {
  const boxes = page.locator(".wt-panel input:not([type=range]):not([type=checkbox])");
  must(await boxes.count(), "There is nowhere to type.");
  for (const box of await boxes.all()) {
    const type = await box.getAttribute("type");
    await box.fill(type === "date" ? "2026-12-15" : (await box.getAttribute("inputmode")) ? "2" : words);
  }
  await page.locator('.wt-panel .wt-button[data-style="main"]').first().click();
}

async function proveList(home: Home, run: number, open: () => Promise<BrowserContext>) {
  const nora = await signedIn(open, home.nora);
  const made = await attempt("1-list", run, nora, async (note) => {
    const { job, failed } = await ask(nora, "Make a grocery list I share with Kabir");
    note(job);
    must(!failed, failed ?? "");
    await fillAndSave(nora, "Milk");
    await nora.getByRole("checkbox", { name: "Milk" }).waitFor({ timeout: WAIT }).catch(() => must(false, "Milk didn't appear after adding it."));
    await fillAndSave(nora, "Eggs");
    await nora.getByRole("checkbox", { name: "Eggs" }).waitFor({ timeout: WAIT }).catch(() => must(false, "Eggs didn't appear."));
    await nora.getByRole("checkbox", { name: "Milk" }).click();
    await nora.locator("input[type=checkbox]:checked").first().waitFor({ timeout: WAIT }).catch(() => must(false, "Ticking Milk did nothing."));
    await addToHome(nora);
    await nora.reload();
    await nora.getByRole("checkbox", { name: "Milk", checked: true }).waitFor({ timeout: WAIT }).catch(() => must(false, "Milk wasn't still ticked after reloading."));

    const kabir = await signedIn(open, home.kabir);
    await visible(kabir, "New from Nora", "Kabir's home doesn't show it.");
    await kabir.getByRole("checkbox", { name: "Milk", checked: true }).waitFor({ timeout: WAIT }).catch(() => must(false, "Kabir doesn't see the same records."));
    await fillAndSave(kabir, "Bread");
    await kabir.getByRole("checkbox", { name: "Bread" }).waitFor({ timeout: WAIT }).catch(() => must(false, "Kabir couldn't add."));
    await nora.reload();
    await nora.getByRole("checkbox", { name: "Bread" }).waitFor({ timeout: WAIT }).catch(() => must(false, "Nora doesn't see what Kabir added."));
  });
  if (!made) return;

  await attempt("2-change", run, nora, async (note) => {
    const box = nora.locator(".wt-panel input:not([type=checkbox])").first();
    await box.fill("half a wo");
    await box.evaluate((element) => void ((element as HTMLElement & { proof?: boolean }).proof = true));
    const { job, failed } = await ask(nora, "Add a box showing how many are left", true);
    note(job);
    must(!failed, failed ?? "");
    await nora.locator(".wt-stat").first().waitFor({ timeout: WAIT }).catch(() => must(false, "No box with a number appeared."));
    must((await box.inputValue()) === "half a wo", "The half-typed words were lost.");
    must(await box.evaluate((element) => (element as HTMLElement & { proof?: boolean }).proof === true), "The text box was rebuilt.");
    const left = () => nora.locator(".wt-stat dd").first().innerText();
    must((await left()).includes("2"), `It says "${await left()}" are left, but 2 are.`);
    await nora.getByRole("checkbox", { name: "Eggs" }).click();
    await nora.waitForFunction(() => document.querySelector(".wt-stat dd")?.textContent?.includes("1"), null, { timeout: WAIT })
      .catch(() => must(false, "The number didn't change after ticking."));
    const { source } = JSON.parse(readFileSync(path.join(folder, `${job}.json`), "utf8")) as Trace;
    const made = outcomes.find((each) => each.proof === "1-list" && each.run === run)!.trace!.source!;
    const now = new Set(source!.split("\n"));
    const touched = made.split("\n").filter((line) => !line.startsWith("root") && !now.has(line));
    must(!touched.length, `Lines that should have stayed changed: ${touched.join(" | ")}`);
  });
}

async function proveTracker(home: Home, run: number, open: () => Promise<BrowserContext>) {
  const nora = await signedIn(open, home.nora);
  await attempt("3-track", run, nora, async (note) => {
    const { job, failed } = await ask(nora, "Track when I water the plants");
    note(job);
    must(!failed, failed ?? "");
    await fillAndSave(nora, "Fern");
    await visible(nora, "Fern", "The watering didn't appear after saving it.");
    await addToHome(nora);
    await nora.reload();
    await visible(nora, "Fern", "The watering was gone after reloading.");
  });
}

/** Looks at what was really saved, not at what the screen says. */
async function checkRecords(homes: Home[]) {
  const { db, close } = await connect(databaseFolder);
  const fail = (proof: string, run: number, why: string) => {
    const outcome = outcomes.find((each) => each.proof === proof && each.run === run);
    if (outcome?.ok) Object.assign(outcome, { ok: false, why });
  };
  for (const [index, home] of homes.entries()) {
    const run = index + 1;
    const items = await db.select({ name: listItems.name, by: people.name }).from(listItems).innerJoin(people, eq(people.id, listItems.addedBy)).where(eq(people.householdId, home.id));
    if (!(items.length === 3 && items.some((item) => item.name === "Bread" && item.by === "Kabir"))) fail("1-list", run, `Saved items are wrong: ${JSON.stringify(items)}`);
    const entries = await db.select({ values: trackerEntries.values, date: trackerEntries.date, fields: trackers.fields }).from(trackerEntries).innerJoin(trackers, eq(trackers.id, trackerEntries.trackerId)).innerJoin(people, eq(people.id, trackerEntries.addedBy)).where(eq(people.householdId, home.id));
    if (entries.length !== 1 || !Object.values(entries[0]!.values).includes("Fern")) fail("3-track", run, `Saved entries are wrong: ${JSON.stringify(entries)}`);
    else console.log(`records ${run}: ${JSON.stringify(entries[0])}`);
  }
  await close();
}

const spentBefore = testSpent();
const homes = await prepare();
const { server, log } = await startServer();
const browser = await launchBrowser();
const open = () => browser.newContext({ viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true });
try {
  for (const [index, home] of homes.entries()) {
    if (only !== "track") await proveList(home, index + 1, open);
    if (only !== "list") await proveTracker(home, index + 1, open);
  }
} finally {
  await browser.close();
  server.kill();
  await new Promise((resolve) => server.once("exit", resolve));
}
if (!only) await checkRecords(homes);

writeFileSync(path.join(folder, "results.json"), JSON.stringify(outcomes, null, 2));
if (log().includes("failed")) console.log("--- server log\n" + log().slice(-1500));
console.log("\n| Request | Passed | Average seconds | Right first time | Repaired |\n|---|---|---|---|---|");
for (const proof of [...new Set(outcomes.map((each) => each.proof))].sort()) {
  const all = outcomes.filter((each) => each.proof === proof);
  const average = all.reduce((sum, each) => sum + (each.trace?.milliseconds ?? 0), 0) / all.length / 1000;
  console.log(`| ${proof} | ${all.filter((each) => each.ok).length}/${all.length} | ${average.toFixed(1)} | ${all.filter((each) => each.trace?.source && !each.trace.firstProblems.length).length} | ${all.filter((each) => each.trace?.repaired).length} |`);
}
console.log(`Spent $${(testSpent() - spentBefore).toFixed(4)} now, $${testSpent().toFixed(4)} in all. ${readdirSync(folder).length} files in ${path.relative(process.cwd(), folder)}`);
