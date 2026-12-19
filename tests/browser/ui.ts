/**
 * Two UI checks that live in the repo: a form button is its own width beside its field, and a
 * story that grew its next pages reopens where the reader was. A real browser, a scratch home and
 * real screens; no AI is called. Screenshots are kept in `.data/browser/ui`.
 *
 * Usage: npm run test:ui
 */
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import { launchBrowser } from "./launch";
import { connect, setConnection } from "@/server/platform/database";
import { openSession, signIn } from "@/server/people";
import { people } from "@/server/people/tables";
import { checkProgram, type CheckWith } from "@/server/programs/check";
import { saveNewModule } from "@/server/programs";
import { startStory, writePart } from "@/server/records/stories";

const databaseUrl = process.argv[2] ?? `.data/browser/ui-${Date.now()}`;
const PORT = 3111;
const address = `http://localhost:${PORT}`;
const shots = ".data/browser/ui";
mkdirSync(shots, { recursive: true });
const env = { ...process.env, DATABASE_URL: databaseUrl, APP_ADDRESS: address };
const command = (script: string, ...given: string[]) =>
  execFileSync(process.execPath, ["--import", "tsx", script, ...given], { env, encoding: "utf8" });

const checks: CheckWith = { tools: [], mayUse: async () => true, trackerFields: new Map(), hiddenWords: [] };
const calendar = [
  'root = Panel("Calendar", [Heading("Our calendar", "Add a visit"), Section("Add a visit", [where, day, add])])',
  '$day = ""',
  '$where = ""',
  'where = TextBox("What is the visit", $where)',
  'day = DatePicker("Which day", $day)',
  'add = Button("Add visit", @ToAssistant("Add a visit on the chosen day"))',
].join("\n");
const pages = Array.from({ length: 10 }, (_, i) => `p${i + 1} = BookPage("Words for page ${i + 1}.", s1)`);
const book = [
  `root = SketchbookStory("A test story", [${Array.from({ length: 10 }, (_, i) => `p${i + 1}`).join(", ")}])`,
  's1 = Scene("river", "morning", [], "A river in the morning")',
  ...pages,
].join("\n");

command("scripts/migrate.ts");
const linkText = command("scripts/owner-link.ts", "Nora", "--currency", "INR", "--time-zone", "Asia/Kolkata");
const code = /\/join\/(\S+)/.exec(linkText)?.[1];
assert.ok(code, "the owner link was not printed");

const connection = await connect(databaseUrl);
await connection.migrate();
setConnection(connection);
const { db } = connection;
const [owner] = await db.select().from(people);
assert.ok(owner, "the home has no owner");
const session = (await openSession(db, (await signIn(db, owner.id, "ui")).secret))!;

const screen = await checkProgram(calendar, checks, "module");
assert.ok(screen.program, `the calendar fixture doesn't pass: ${screen.problems.map((each) => each.message).join(" ")}`);
const saved = await saveNewModule(session, { program: screen.program, library: "module", shareWith: [] });

const story = await checkProgram(book, checks, "book");
assert.ok(story.program, `the story fixture doesn't pass: ${story.problems.map((each) => each.message).join(" ")}`);
const told = await startStory(session, { title: "A test story", theme: "storybook", length: 10, beats: Array.from({ length: 10 }, () => "A page") });
await writePart(session, { id: told.id, key: "1", narrative: "Words for page 1.", scene: story.program });
await connection.close();

const server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", String(PORT)], { env, stdio: "ignore" });
const browser = await launchBrowser();
let wrong = 0;
const say = (ok: boolean, words: string) => {
  if (!ok) wrong++;
  console.log(`${ok ? "ok  " : "WRONG"} ${words}`);
};
try {
  for (let tries = 0; tries < 120 && !(await fetch(address).then((each) => each.ok, () => false)); tries++) {
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  const context = await browser.newContext({ viewport: { width: 1100, height: 900 } });
  const page = await context.newPage();
  page.setDefaultTimeout(30_000);
  await page.goto(`${address}/join/${code}`);
  await page.getByRole("heading", { name: "Hello, Nora" }).waitFor();
  await page.getByRole("button", { name: "Open my home" }).click();
  await page.getByRole("heading", { name: "Nora's home" }).waitFor();

  // 1. The Add button sits beside the last field, at its own width.
  await page.goto(`${address}/open/${saved.id}`);
  const form = page.locator(".wt-section").filter({ has: page.getByRole("heading", { name: "Add a visit", exact: true }) }).first();
  await form.waitFor();
  const [formBox, buttonBox] = await Promise.all([form.boundingBox(), form.locator(".wt-button").last().boundingBox()]);
  assert.ok(formBox && buttonBox, "the form or its button has no box");
  say(buttonBox!.width < formBox!.width * 0.4, `the Add button is ${Math.round(buttonBox!.width)} px in a ${Math.round(formBox!.width)} px form`);
  await page.screenshot({ path: `${shots}/calendar.png`, fullPage: true });

  // 2. A story that has more pages opens at the page it was left on, not the cover.
  await page.goto(`${address}/story/${told.id}`);
  await page.locator(".sb").first().waitFor({ timeout: 60_000 });
  await page.waitForTimeout(2000);
  const status = async () => (await page.locator(".sb-status").first().textContent()) ?? "";
  const turn = async (key: string) => {
    await page.keyboard.press(key);
    await page.waitForTimeout(2200);
    return status();
  };
  await page.locator(".sb").first().evaluate((each) => (each as HTMLElement).focus());
  let at = "";
  for (let step = 0; step < 10 && !at.includes("4–5"); step++) at = await turn("ArrowRight");
  say(at.includes("4–5"), `read to ${JSON.stringify(at)} of 10 pages`);
  await page.waitForTimeout(2500);
  await page.reload();
  await page.locator(".sb").first().waitFor({ timeout: 60_000 });
  await page.waitForTimeout(3000);
  await page.locator(".sb").first().evaluate((each) => (each as HTMLElement).focus());
  const after = await turn("ArrowRight");
  say(after.includes("6–7"), `reopened at the reader's page: a turn from there gives ${JSON.stringify(after)}`);
  await page.screenshot({ path: `${shots}/story.png` });

  // 3. The same form on a phone: nothing is wider than the screen.
  const phone = await browser.newContext({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true });
  const small = await phone.newPage();
  small.setDefaultTimeout(30_000);
  const savedState = await context.storageState();
  await small.context().addCookies(savedState.cookies);
  await small.goto(`${address}/open/${saved.id}`);
  await small.locator(".wt-section").filter({ has: small.getByRole("heading", { name: "Add a visit", exact: true }) }).first().waitFor();
  const [phoneForm, phoneButton] = await Promise.all([
    small.locator(".wt-section").filter({ has: small.getByRole("heading", { name: "Add a visit", exact: true }) }).first().boundingBox(),
    small.locator(".wt-section").filter({ has: small.getByRole("heading", { name: "Add a visit", exact: true }) }).first().locator(".wt-button").last().boundingBox(),
  ]);
  say(Boolean(phoneForm && phoneButton) && phoneButton!.width <= 375 && phoneForm!.width <= 375, `on a phone the form is ${Math.round(phoneForm?.width ?? 0)} px and the button ${Math.round(phoneButton?.width ?? 0)} px`);
  await small.screenshot({ path: `${shots}/calendar-phone.png`, fullPage: true });
} finally {
  await browser.close();
  server.kill();
}
console.log(`\nScreenshots in ${shots}. ${wrong ? `${wrong} wrong.` : "All right."}`);
process.exit(wrong ? 1 : 0);
