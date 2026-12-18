/**
 * A brand-new home from its first minute, with the real AI and no made-up family: one sentence about
 * who lives there, the homes it builds, and what people then ask for. It costs a few cents.
 *
 * Usage: npm run test:new-home [-- the steps to run, such as "memory|print"]
 */
import { execFileSync, spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import { type Page } from "@playwright/test";
import { answered, askWidToday, launchBrowser } from "./launch";

const only = process.argv[2] ?? "";
const PORT = 3114;
const address = `http://localhost:${PORT}`;
const pictures = ".data/browser/new-home";
mkdirSync(pictures, { recursive: true });
const env = { ...process.env, DATABASE_URL: `.data/browser/new-${Date.now()}`, APP_ADDRESS: address, SAMPLE_FAMILY: "off" };
const command = (...args: string[]) => execFileSync(process.execPath, ["--import", "tsx", ...args], { env, encoding: "utf8" });
command("scripts/migrate.ts");
const ownerLink = /http\S+\/join\/\S+/.exec(command("scripts/owner-link.ts", "Emma", "--currency", "INR", "--time-zone", "Asia/Kolkata"))![0];
const server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", String(PORT)], { env, stdio: ["ignore", "ignore", "inherit"] });
const browser = await launchBrowser(["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"]);
const problems: string[] = [];
let failed = 0;

const enter = async (link: string, name: string) => {
  const context = await browser.newContext({ viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true, permissions: ["microphone"] });
  const page = await context.newPage();
  page.setDefaultTimeout(20_000);
  page.on("pageerror", (error) => problems.push(`${name}: ${error.message.slice(0, 300)}`));
  await page.goto(link);
  await page.getByRole("button", { name: "Open my home" }).click();
  await page.getByRole("heading", { name: `${name}'s home` }).waitFor();
  return page;
};
const step = async (page: Page, name: string, work: () => Promise<string | void>, always = false) => {
  if (only && !always && !new RegExp(only).test(name)) return;
  const began = Date.now();
  try {
    const note = await work();
    await page.waitForTimeout(2500);
    const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    if (wide > 1) problems.push(`${name}: ${wide}px wider than the phone`);
    if (await page.getByText("Part of this couldn't be shown").count()) problems.push(`${name}: part of it couldn't be shown`);
    // Without a graphics chip, photographing a book that turns in 3D can jam the whole browser.
    if (!(await page.locator(".wt-book").count())) await page.screenshot({ path: `${pictures}/${name}.png`, fullPage: true, timeout: 8000 }).catch(() => {});
    const asked = Date.now();
    await Promise.race([page.evaluate(() => new Promise((done) => requestAnimationFrame(() => done(1)))), new Promise((_, stop) => setTimeout(() => stop(new Error("The page stopped answering")), 30_000))]);
    if (Date.now() - asked > 2000) problems.push(`${name}: the page took ${Date.now() - asked} ms to answer`);
    console.log(`ok  ${name} (${((Date.now() - began) / 1000).toFixed(0)} s)${note ? ` ${note}` : ""}`);
  } catch (error) {
    failed++;
    if (!(await page.locator(".wt-book").count().catch(() => 1))) await page.screenshot({ path: `${pictures}/${name}-failed.png`, timeout: 8000 }).catch(() => {});
    console.log(`FAILED  ${name}: ${(error as Error).message.split("\n").slice(0, 2).join(" ")}\n    ${(await page.getByRole("alert").allInnerTexts()).join(" | ").slice(0, 400)}`);
  }
};
const built = async (page: Page) => {
  await page.getByRole("button", { name: /^Try asking/ }).waitFor({ timeout: 180_000 });
  return (await page.locator("article .wt-panel > h2").allInnerTexts()).join(", ");
};
/** Asks in a new chat. The answer stays in the chat; `to` says what it should be: a screen or a story. */
const ask = async (page: Page, words: string, to: RegExp) => {
  await askWidToday(page, address, words);
  await answered(page);
  await page.locator(to.source.includes("story") ? "[data-story], .wt-book, .wt-panel" : ".wt-panel, .wt-discovery, canvas").last().waitFor({ timeout: 30_000 });
};
const more = async (page: Page, does: string) => {
  await page.getByRole("button", { name: "What you can do here" }).click();
  await page.getByRole("button", { name: does }).click();
};

try {
  for (let tries = 0; tries < 60 && !(await fetch(address).then((each) => each.ok, () => false)); tries++) await new Promise((resolve) => setTimeout(resolve, 500));
  const emma = await enter(ownerLink, "Emma");
  await step(emma, "owner-home", async () => {
    await emma.getByLabel("Describe your family").fill("I'm Emma, married to Raj. Our son Aarav is 8 and my father, we call him Grandpa, lives with us.");
    await emma.getByRole("button", { name: "Show me" }).click();
    await emma.getByRole("button", { name: "Add my family" }).click({ timeout: 60_000 });
    await emma.getByText("Building your home").waitFor();
    return built(emma);
  }, true);

  const linkFor = async (name: string) => {
    await emma.goto(`${address}/more/people`);
    await emma.getByRole("listitem").filter({ has: emma.getByText(name, { exact: true }) }).getByRole("button", { name: "Make a link" }).click();
    return emma.getByRole("region", { name: `Link for ${name}` }).getByLabel("Link", { exact: true }).inputValue();
  };
  const grandpa = await enter(await linkFor("Grandpa"), "Grandpa");
  await step(grandpa, "grandparent-home", () => built(grandpa), true);
  if (!only || new RegExp(only).test("child-home")) {
    const aarav = await enter(await linkFor("Aarav"), "Aarav");
    await step(aarav, "child-home", () => built(aarav));
  }

  await step(emma, "tree", async () => {
    await ask(emma, "Show our family tree. Grandpa's wife was Grandma Lila, born 1948, died 2016. She was my mother", /\/open\//);
    await emma.getByRole("region", { name: "Family tree" }).getByRole("button", { name: /Lila/ }).waitFor();
  });
  await step(emma, "history", async () => {
    await emma.goto(`${address}/family/history`);
    await emma.getByRole("region", { name: "Family tree" }).getByRole("button", { name: /Aarav/ }).waitFor();
  });
  await step(grandpa, "treasure", async () => {
    await ask(grandpa, "My old transistor radio. It's a brown leather box with a silver front, two round dials and a thin aerial. My brother Sam gave it to me. I'd like to turn it around", /\/open\//);
    await grandpa.locator(".wt-stage canvas").waitFor({ timeout: 40_000 });
  });
  await step(grandpa, "memory", async () => {
    await grandpa.goto(address);
    const panel = grandpa.locator(".wt-panel").filter({ has: grandpa.locator(".wt-record") });
    await panel.getByRole("button", { name: "Start recording" }).click();
    await grandpa.waitForTimeout(1500);
    await panel.getByRole("button", { name: "Stop" }).click();
    await panel.locator("audio").waitFor();
    const boxes = panel.locator("input[type=text]");
    await boxes.nth(0).fill("The red bicycle");
    await boxes.nth(1).fill("I saved for a whole summer to buy it. The first ride ended in the river, and I laughed all the way home.");
    await panel.locator('.wt-button[data-style="main"]').last().click();
    await panel.locator("audio").waitFor({ state: "detached" });
  });
  let told = "";
  await step(grandpa, "story-from-memory", async () => {
    await ask(grandpa, "Turn my memory of the red bicycle into a picture book", /\/story\//);
    told = grandpa.url();
    await grandpa.getByRole("button", { name: "What you can do here" }).click();
    await grandpa.getByText("Made from “The red bicycle”").waitFor();
    await grandpa.getByLabel("The recording of The red bicycle").waitFor();
    await grandpa.keyboard.press("Escape");
  });
  await step(grandpa, "print", async () => {
    await more(grandpa, "Print it as a book");
    await grandpa.waitForURL(/\/print$/);
    await grandpa.locator(".wt-sheet").nth(3).waitFor();
    const sheets = await grandpa.locator(".wt-sheet").count();
    const paper = (await grandpa.pdf({ format: "A5", printBackground: true })).toString("latin1").match(/\/Type\s*\/Page[^s]/g)?.length;
    if (paper !== sheets) throw new Error(`${sheets} sheets took ${paper} sides of paper`);
    await grandpa.goto(told);
  });
  await step(grandpa, "change-told", async () => {
    const before = await grandpa.evaluate(() => document.querySelector(".wt-book")?.textContent);
    await more(grandpa, "Change it");
    await grandpa.getByRole("dialog").locator("textarea").fill("Add a clever duck called Percy who helps on every page");
    await grandpa.getByRole("dialog").getByRole("button", { name: "Change it" }).click();
    await grandpa.waitForFunction((old) => /Percy/.test(document.querySelector(".wt-book")?.textContent ?? "") && document.querySelector(".wt-book")!.textContent !== old, before, { timeout: 120_000 });
  });
  await step(grandpa, "told-to-choices", async () => {
    await more(grandpa, "Let me choose what happens");
    await grandpa.getByRole("dialog").getByRole("button", { name: "Make it" }).click();
    await grandpa.waitForURL((url) => url.href !== told, { timeout: 240_000 });
    await grandpa.locator(".wt-two button:not([disabled])").first().waitFor({ timeout: 60_000 });
  });
  await step(grandpa, "change-ahead", async () => {
    await grandpa.locator(".wt-two button:not([disabled])").first().click();
    await grandpa.waitForTimeout(2000);
    await grandpa.locator(".wt-two button:not([disabled])").first().waitFor({ timeout: 90_000 });
    await more(grandpa, "Change what happens next");
    await grandpa.getByRole("dialog").locator("textarea").fill("From here on it starts to snow, in the middle of summer");
    await grandpa.getByRole("dialog").getByRole("button", { name: "Change it" }).click();
    await grandpa.getByText("Changing the story").waitFor();
    await grandpa.getByText("Changing the story").waitFor({ state: "detached", timeout: 240_000 });
    await grandpa.waitForTimeout(2000);
    await grandpa.locator(".wt-two button:not([disabled])").first().waitFor({ timeout: 60_000 });
    return (await grandpa.locator(".wt-typed").innerText()).slice(0, 140);
  });
  await step(grandpa, "choices-to-told", async () => {
    const here = grandpa.url();
    await more(grandpa, "Tell my way through as a story");
    await grandpa.getByRole("dialog").getByRole("button", { name: "Make it" }).click();
    await grandpa.waitForURL((url) => url.href !== here, { timeout: 180_000 });
    await grandpa.getByRole("button", { name: "Next", exact: true }).waitFor();
  });
  await step(grandpa, "shelf", async () => {
    await grandpa.goto(told);
    await grandpa.getByRole("button", { name: "What you can do here" }).click();
    await grandpa.getByRole("button", { name: "Put it in the Family Storybook" }).click();
    await grandpa.getByText("It's in the Family Storybook now").waitFor();
    await emma.goto(`${address}/family/storybook`);
    await emma.locator(".wt-shelf button").first().waitFor();
  });
  await step(emma, "week", async () => {
    await emma.goto(`${address}/family`);
    for (const words of ["Aarav lost his front tooth today!", "Raj fixed the kitchen tap all by himself", "We are going to Goa in January"]) {
      await emma.getByLabel("Tell the family something").fill(words);
      await emma.getByRole("button", { name: "Share", exact: true }).click();
      await emma.getByText(words).waitFor();
    }
    await emma.reload();
    await emma.getByRole("button", { name: "Tell the story of our week" }).click();
    await emma.getByRole("region", { name: "Our week" }).getByRole("link").click({ timeout: 150_000 });
    await emma.getByRole("button", { name: "Next", exact: true }).waitFor();
  });
  await step(emma, "two-people", async () => {
    await emma.goto(`${address}/family`);
    await emma.getByLabel("Who to talk to").getByRole("button", { name: "Grandpa" }).click();
    await emma.getByRole("button", { name: "Who is here, and more" }).click();
    await emma.getByRole("link", { name: "Everything you and Grandpa share" }).click();
    await emma.getByRole("button", { name: "Change this page" }).click();
    await emma.getByRole("dialog").locator("textarea").fill("Put the stories we share first, right at the top");
    await emma.getByRole("dialog").getByRole("button", { name: "Change it" }).click();
    await emma.getByRole("button", { name: "Put it back to how it was" }).waitFor({ timeout: 120_000 });
    if (!/\/family\/with\//.test(emma.url())) throw new Error(`It left the page for ${emma.url()}`);
  });
  await step(emma, "reset", async () => {
    await emma.goto(address);
    const first = await emma.locator("article .wt-panel h2").first().innerText();
    await emma.getByRole("button", { name: "Move things around" }).click();
    await emma.getByRole("button", { name: `Take ${first} off my home` }).click();
    await emma.getByRole("button", { name: "Keep this" }).click();
    await emma.locator("article").getByRole("heading", { name: first, exact: true }).waitFor({ state: "detached" });
    await emma.getByRole("button", { name: "Move things around" }).click();
    await emma.getByRole("button", { name: "Reset my page" }).click();
    await emma.getByRole("button", { name: "Yes, reset my page" }).click();
    await emma.locator("article").getByRole("heading", { name: first, exact: true }).waitFor();
    await emma.getByRole("button", { name: "Undo" }).click();
    await emma.locator("article").getByRole("heading", { name: first, exact: true }).waitFor({ state: "detached" });
  });
} finally {
  await browser.close();
  server.kill();
  for (const each of new Set(problems)) console.error(`PROBLEM  ${each}`);
}
process.exitCode = failed || problems.length ? 1 : 0;
