/**
 * The chats, with the real AI, at phone and desktop size: each person's own, the household's, the chat
 * of a screen, what stays private, and what is still there after opening the page again. It uses its
 * own new home and costs a few cents. Usage: npm run test:chat [-- the steps to run]
 */
import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import type { Page } from "@playwright/test";
import { createHousehold, signIn } from "@/server/people";
import { connect } from "@/server/platform/database";
import { launchBrowser } from "./launch";

const only = new RegExp(process.argv[2] ?? "");
const PORT = 3116;
const address = `http://localhost:${PORT}`;
const pictures = ".data/browser/chat";
mkdirSync(pictures, { recursive: true });
const database = `.data/browser/chat-${Date.now()}`;

const connection = await connect(database);
await connection.migrate();
const home = await createHousehold(connection.db, { name: "Chat", currency: "USD", timeZone: "Asia/Kolkata", people: [{ name: "Emma", role: "owner" }, { name: "Raj", role: "owner_delegate" }, { name: "Aarav", role: "child" }] });
const secrets = new Map<string, string>();
for (const each of home.people) secrets.set(each.name, (await signIn(connection.db, each.id, "Test")).secret);
await connection.close();

const env = { ...process.env, DATABASE_URL: database, APP_ADDRESS: address, SAMPLE_FAMILY: "off" };
const server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", String(PORT)], { env, stdio: ["ignore", "ignore", "pipe"] });
server.stderr.on("data", (data) => console.log(`    server: ${String(data).slice(0, 600)}`));
const browser = await launchBrowser();
let failed = 0;
const problems: string[] = [];

const enter = async (name: string, wide: boolean) => {
  const context = await browser.newContext({ viewport: wide ? { width: 1440, height: 900 } : { width: 390, height: 844 }, hasTouch: !wide, isMobile: !wide });
  await context.addCookies([{ name: "widtoday", value: secrets.get(name)!, url: address }]);
  const page = await context.newPage();
  page.setDefaultTimeout(15_000);
  page.on("pageerror", (error) => problems.push(`${name}: ${error.message.slice(0, 300)}`));
  page.on("console", (message) => message.type() === "error" && !/404|409|favicon/.test(message.text()) && problems.push(`${name}: ${message.text().slice(0, 300)}`));
  return page;
};
const step = async (page: Page, name: string, work: () => Promise<string | void>) => {
  if (!only.test(name)) return;
  const began = Date.now();
  try {
    const note = await work();
    await page.waitForTimeout(900);
    const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    if (wide > 1) problems.push(`${name}: ${wide}px too wide`);
    await page.screenshot({ path: `${pictures}/${name}.png` });
    console.log(`ok  ${name} (${((Date.now() - began) / 1000).toFixed(0)} s)${note ? ` ${note}` : ""}`);
  } catch (error) {
    failed++;
    await page.screenshot({ path: `${pictures}/${name}-failed.png` }).catch(() => {});
    console.log(`FAILED  ${name}: ${(error as Error).message.split("\n").slice(0, 3).join(" ")}\n    ${(await page.getByRole("alert").allInnerTexts().catch(() => [])).join(" | ").slice(0, 500)}`);
  }
};
const say = async (page: Page, words: string) => {
  await page.getByRole("textbox", { name: "Message" }).fill(words);
  await page.getByRole("button", { name: "Send", exact: true }).click();
};
/** Waits until WidToday has finished, and fails with its own words if it couldn't. */
const answered = async (page: Page) => {
  await page.getByRole("button", { name: "Stop", exact: true }).waitFor({ timeout: 10_000 }).catch(() => {});
  await page.getByRole("button", { name: "Send", exact: true }).waitFor({ timeout: 240_000 });
  const trouble = page.locator('[data-trouble="true"]').last();
  if (await trouble.count()) throw new Error(`WidToday said: ${(await trouble.innerText()).replace(/\s+/g, " ")}`);
};
const until = async (what: string, test: () => Promise<boolean>, ms = 15_000) => {
  for (const end = Date.now() + ms; Date.now() < end; await new Promise((resolve) => setTimeout(resolve, 250))) if (await test()) return;
  throw new Error(what);
};

try {
  for (let tries = 0; tries < 60 && !(await fetch(address).then((each) => each.ok, () => false)); tries++) await new Promise((resolve) => setTimeout(resolve, 500));
  const emma = await enter("Emma", true);
  const raj = await enter("Raj", false);
  const aarav = await enter("Aarav", false);

  await step(emma, "01-own-chat", async () => {
    await emma.goto(`${address}/chat`);
    await emma.waitForURL(/\/chat\/[0-9a-f-]{36}/);
    await emma.getByRole("link", { name: /Our household/ }).waitFor();
    await emma.getByRole("textbox", { name: "Message" }).waitFor();
    if (await emma.locator("[class*='shown'] :is(h1, h2, button)").count()) throw new Error("An empty chat isn't empty");
  });
  await step(emma, "02-make-a-list", async () => {
    let early = false;
    await say(emma, "A grocery list I can add to and tick");
    const watching = until("", async () => (early = (await emma.locator("[data-writing]").count()) > 0), 60_000).catch(() => {});
    await answered(emma);
    await watching;
    await emma.locator("article .wt-panel").last().waitFor();
    return early ? "It could be seen while it was written." : "It was not seen while it was written.";
  });
  await step(emma, "03-do-something", async () => {
    await say(emma, "Add milk and eggs to it");
    await answered(emma);
    await until("Milk isn't on the list", async () => /milk/i.test(await emma.locator("article .wt-panel").last().innerText()));
    if ((await emma.locator("article .wt-panel").count()) !== 1) throw new Error("There is more than one screen");
    if (await emma.getByText("Add milk and eggs to it").count()) throw new Error("What was said is shown");
  });
  await step(emma, "04-change-it", async () => {
    await say(emma, "Show how many are left, at the top");
    await answered(emma);
    await until("No count", async () => /\b2\b/.test(await emma.locator("article .wt-panel").last().innerText()));
  });
  await step(emma, "04b-undo-a-change", async () => {
    await emma.getByRole("button", { name: "Undo" }).click();
    await until("The change is still there", async () => !/left/i.test(await emma.locator("article .wt-panel").innerText()));
  });
  await step(emma, "04c-something-else", async () => {
    await say(emma, "Why does a heavy ball fall as fast as a light one?");
    await answered(emma);
    await emma.locator(".wt-world").first().waitFor();
    if (await emma.getByRole("textbox", { name: /add|item|need/i }).count()) throw new Error("The list is still on the screen");
    await emma.waitForTimeout(2500);
  });
  await step(emma, "04d-bring-it-back", async () => {
    await emma.getByRole("button", { name: "What you can do here" }).click();
    await emma.getByRole("heading", { name: "Earlier in this chat" }).waitFor();
    await emma.getByRole("button", { name: /grocer/i }).first().click();
    await until("The list didn't come back", async () => /milk/i.test((await emma.locator("article .wt-panel").innerText().catch(() => "")) ?? ""));
  });
  await step(emma, "05-after-opening-again", async () => {
    await emma.reload();
    await until("The list is gone", async () => /milk/i.test((await emma.locator("article .wt-panel").last().innerText().catch(() => "")) ?? ""));
  });
  await step(raj, "06-phone-chats", async () => {
    await raj.goto(`${address}/chat`);
    await raj.getByRole("heading", { name: "Chats" }).waitFor();
    if (await raj.getByText(/grocery/i).count()) throw new Error("Raj can see Emma's private chat");
    const made = await raj.evaluate(() => fetch("/api/app/artifacts", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ input: {} }) }).then((each) => each.json()));
    if (made.result.artifacts.length) throw new Error("Raj is shown what Emma made");
  });
  await step(raj, "07-household-says", async () => {
    await raj.getByRole("link", { name: /Our household/ }).click();
    await say(raj, "We decided to paint the hall blue");
    await raj.getByText("We decided to paint the hall blue").waitFor();
    await raj.waitForTimeout(2500);
    if (await raj.locator("article, [data-trouble]").count()) throw new Error("WidToday answered without being asked");
  });
  await step(emma, "08-household-hears", async () => {
    await emma.getByRole("link", { name: /Our household/ }).click();
    await emma.getByText("We decided to paint the hall blue").waitFor();
    await emma.getByRole("button", { name: "Keep this" }).first().click();
    await emma.getByRole("button", { name: /A decision/ }).click();
    await emma.getByText(/^Kept\./).waitFor();
  });
  await step(emma, "09-household-asks", async () => {
    await say(emma, "@WidToday a vote on what we eat on Sunday: pasta, curry or pizza");
    await answered(emma);
    await emma.locator("article .wt-panel").last().waitFor();
  });
  await step(raj, "10-household-votes", async () => {
    await until("The vote didn't reach Raj", async () => (await raj.locator("article .wt-panel").count()) > 0, 25_000);
    await raj.getByRole("button", { name: /pasta/i }).first().click();
    await until("The vote wasn't counted", async () => /1/.test(await raj.locator("article .wt-panel").last().innerText()));
  });
  await step(emma, "11-what-home-knows", async () => {
    await emma.goto(`${address}/family/knows`);
    await emma.getByText(/paint the hall blue/).first().waitFor();
  });
  await step(emma, "12-home", async () => void (await emma.goto(address), await emma.getByRole("heading", { name: "Emma's home" }).waitFor()));
  await step(emma, "13-explore", async () => {
    await emma.getByRole("button", { name: "Explore" }).first().click();
    await emma.getByRole("heading", { name: "Ideas for your home" }).waitFor();
  });
  await step(emma, "14-made-here", async () => {
    await emma.goto(`${address}/made/Screens`);
    await emma.getByText(/grocer/i).first().waitFor();
  });
  await step(emma, "15-hide-toolbar", async () => {
    await emma.getByRole("button", { name: "Hide the toolbar" }).click();
    await emma.getByRole("button", { name: "Show the toolbar" }).waitFor();
    await emma.reload();
    await emma.getByRole("button", { name: "Show the toolbar" }).click();
  });
  await step(aarav, "16-child-explore", async () => {
    await aarav.goto(`${address}/explore`);
    await aarav.getByRole("heading", { name: "What shall we do?" }).waitFor();
    if (await aarav.getByText("What if?").count()) throw new Error("A child is offered money");
  });
  await step(aarav, "17-child-dream", async () => {
    await aarav.goto(`${address}/chat/new`);
    await say(aarav, "A short dream story about the moon");
    await answered(aarav);
    await until("No story", async () => (await aarav.locator(".wt-told .wt-scene").count()) > 0);
    const low = await aarav.getByRole("button", { name: "Next", exact: true }).boundingBox();
    if (!low || low.y + low.height > 725) throw new Error("Next is under the box");
  });
  await step(aarav, "17b-a-slideshow-twice", async () => {
    await aarav.goto(`${address}/chat/new`);
    await say(aarav, "A slideshow story about a dragon who can't fly");
    await answered(aarav);
    for (const time of ["first", "second"]) {
      await aarav.locator(".wt-told .wt-scene").waitFor();
      await aarav.getByRole("button", { name: "Next", exact: true }).click();
      if (/slideIndex/.test(aarav.url())) throw new Error(`The address changed the ${time} time`);
      const here = aarav.url();
      await aarav.getByRole("button", { name: "Home" }).last().click();
      await aarav.waitForURL(`${address}/`);
      await aarav.goto(here);
    }
  });
  await step(aarav, "18-child-engine", async () => {
    await aarav.goto(`${address}/chat/new`);
    await say(aarav, "How does a car engine work?");
    await answered(aarav);
    await aarav.locator(".wt-world").first().waitFor();
    await aarav.waitForTimeout(2500);
  });
  await step(aarav, "18b-child-steers-it", async () => {
    const slider = aarav.locator(".wt-field input[type=range]").first();
    const before = await aarav.locator(".wt-world").first().screenshot();
    await slider.fill(await slider.evaluate((each) => (each as HTMLInputElement).max));
    await aarav.waitForTimeout(1200);
    if (before.equals(await aarav.locator(".wt-world").first().screenshot())) throw new Error("Nothing moves");
  });
  await step(aarav, "19-child-andromeda", async () => {
    await say(aarav, "How far away is the Andromeda galaxy?");
    await answered(aarav);
    await aarav.getByText(/million light-years/).first().waitFor();
    await aarav.waitForTimeout(3000);
  });
  await step(aarav, "20-child-model", async () => {
    await say(aarav, "How do bicycle gears work?");
    await answered(aarav);
    await aarav.locator(".wt-world").first().waitFor();
    if (await aarav.getByText(/million light-years/).count()) throw new Error("The galaxy is still there");
  });
  await step(aarav, "21-child-volcano-wide", async () => {
    await aarav.setViewportSize({ width: 1280, height: 900 });
    await aarav.goto(`${address}/chat/new`);
    await say(aarav, "What happens inside a volcano?");
    await answered(aarav);
    await aarav.locator(".wt-world").first().waitFor();
    await aarav.waitForTimeout(2500);
  });
  await step(emma, "22-app", async () => {
    await emma.goto(`${address}/chat/new`);
    await say(emma, "An app about our garden, with a list of what to plant");
    await answered(emma);
    await emma.locator("article article").first().waitFor();
  });
  await step(emma, "23-app-own-chat", async () => {
    const id = await emma.evaluate(() => fetch("/api/app/apps", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ input: {} }) }).then((each) => each.json()).then((each) => each.result[0].id));
    await emma.goto(`${address}/app/${id}`);
    await emma.waitForURL(/\/chat\/[0-9a-f-]{36}/);
    await say(emma, "Add tomatoes to the list");
    await answered(emma);
    await until("Tomatoes aren't there", async () => /tomato/i.test(await emma.locator("article").last().innerText()), 20_000);
  });
  await step(emma, "24-something-else-in-an-app", async () => {
    const before = emma.url();
    await say(emma, "How does a light bulb work?");
    await answered(emma).catch(() => {});
    await emma.waitForURL((url) => url.href !== before, { timeout: 30_000 });
    await emma.locator(".wt-world, .wt-engine").first().waitFor();
    await emma.goto(before);
    await emma.getByRole("heading", { name: /garden/i }).first().waitFor();
  });
  await step(emma, "25-add-a-person", async () => {
    await emma.goto(`${address}/chat/new`);
    await say(emma, "A packing list for the beach");
    await answered(emma);
    await emma.getByRole("button", { name: "What you can do here" }).click();
    await emma.getByRole("checkbox", { name: "Raj" }).check();
    await emma.getByRole("button", { name: "Add them" }).click();
    await emma.getByRole("button", { name: "@WidToday" }).waitFor();
    await raj.goto(`${address}/chat`);
    const before = await raj.evaluate((thread) => fetch("/api/app/thread", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ input: { id: thread } }) }).then((each) => each.json()), emma.url().split("/").at(-1)!);
    if (before.result.messages.length) throw new Error("Raj can read what came before he was added");
  });
  await step(emma, "26-stop", async () => {
    await emma.goto(`${address}/chat/new`);
    await say(emma, "A picture book about a very long journey");
    await emma.waitForTimeout(2500);
    await emma.getByRole("button", { name: "Stop", exact: true }).click();
    await emma.getByText(/^Stopped/).waitFor({ timeout: 20_000 });
  });
  await step(aarav, "27-adventure", async () => {
    await aarav.setViewportSize({ width: 390, height: 844 });
    await aarav.goto(`${address}/explore`);
    await aarav.getByRole("button", { name: /^Story with choices/ }).click();
    if (await aarav.getByText("8-bit").count()) throw new Error("The look is asked for");
    await say(aarav, "A treasure hunt under the sea");
    await answered(aarav);
    await aarav.getByRole("group", { name: "What happens next?" }).waitFor({ timeout: 60_000 });
  });
  await step(aarav, "28-adventure-choice", async () => {
    const words = await aarav.locator(".wt-typed").innerText();
    await aarav.getByRole("group", { name: "What happens next?" }).getByRole("button").first().click();
    await until("The story didn't move on", async () => (await aarav.locator(".wt-typed").innerText().catch(() => words)) !== words, 60_000);
  });
  await step(emma, "29-home", async () => {
    await emma.goto(address);
    await emma.getByText("Building your home").waitFor({ state: "detached", timeout: 120_000 });
    if (await emma.getByText(/Open its chat/).count()) throw new Error("It still says Open its chat");
    await emma.locator("[data-opens] h2").first().click();
    await emma.waitForURL(/\/chat\//);
    await emma.locator("article").first().waitFor();
  });
} finally {
  await browser.close();
  server.kill();
}
for (const each of new Set(problems)) console.log(`PROBLEM  ${each}`);
console.log(failed || problems.length ? `\n${failed} failed, ${new Set(problems).size} problems` : "\nAll as expected");
process.exit(failed ? 1 : 0);
