/**
 * Makes something from every card as a person would: pressing, waiting, reading and choosing, with the
 * real AI and the made-up family. It costs a few cents.
 *
 * Usage: npm run test:ai:screens [-- part of a step's name]
 */
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import { chromium, type Page } from "@playwright/test";

const only = process.argv[2] ?? "";
const PORT = 3113;
const address = `http://localhost:${PORT}`;
const pictures = ".data/browser/cards";
mkdirSync(pictures, { recursive: true });
const databaseUrl = `.data/browser/cards-${Date.now()}`;
const env = { ...process.env, DATABASE_URL: databaseUrl, APP_ADDRESS: address };
const said = execFileSync(process.execPath, ["--import", "tsx", "mock/family.ts", databaseUrl], { env, encoding: "utf8" });
const links = Object.fromEntries([...said.matchAll(/(\w+)\s+(http\S+\/join\/\S+)/g)].map(([, name, link]) => [name, link!]));
const server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", String(PORT)], { env, stdio: ["ignore", "ignore", "inherit"] });
const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const problems: string[] = [];
let failed = 0;

try {
  for (let tries = 0; tries < 60 && !(await fetch(address).then((each) => each.ok, () => false)); tries++) await new Promise((resolve) => setTimeout(resolve, 500));
  const enter = async (name: string) => {
    const context = await browser.newContext({ viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true });
    const page = await context.newPage();
    page.setDefaultTimeout(20_000);
    page.on("pageerror", (error) => problems.push(`${name}: ${error.message.slice(0, 300)}`));
    await page.goto(links[name]!);
    await page.getByRole("button", { name: "Open my home" }).click();
    await page.getByRole("heading", { name: `${name}'s home` }).waitFor();
    return page;
  };
  const step = async (page: Page, name: string, work: () => Promise<string | void>) => {
    if (only && !name.includes(only)) return;
    const began = Date.now();
    try {
      const note = await work();
      await page.waitForTimeout(2500);
      await page.screenshot({ path: `${pictures}/${name}.png`, timeout: 8000 }).catch(() => {});
      console.log(`ok  ${name} (${((Date.now() - began) / 1000).toFixed(0)} s)${note ? ` ${note}` : ""}`);
    } catch (error) {
      failed++;
      await page.screenshot({ path: `${pictures}/${name}-failed.png`, timeout: 8000 }).catch(() => {});
      console.log(`FAILED  ${name}: ${(error as Error).message.split("\n")[0]}\n    ${(await page.getByRole("alert").allInnerTexts()).join(" | ").slice(0, 300)}`);
    }
  };
  const fromCard = async (page: Page, card: string, words: string, look: string | null, to: RegExp) => {
    await page.goto(`${address}/explore`);
    await page.getByRole("main").getByRole("button", { name: card }).first().click();
    const sheet = page.getByRole("dialog");
    if (look) await sheet.getByRole("radio", { name: look, exact: true }).click();
    await sheet.locator("textarea").fill(words);
    await sheet.getByRole("button", { name: "Make it" }).click();
    await page.waitForURL(to, { timeout: 180_000 });
  };

  const aarav = await enter("Aarav");
  for (const [name, look] of [["sketchbook", "Picture book"], ["slideshow", "Slideshow"], ["dream", "Dream"]] as const) {
    await step(aarav, name, async () => {
      await fromCard(aarav, "Story", "Grandpa and Aarav find a whale in the swimming pool", look, /\/story\//);
      await aarav.getByRole("button", { name: "Next", exact: true }).waitFor();
      for (let turns = 0; turns < 3; turns++) {
        await aarav.getByRole("button", { name: "Next", exact: true }).click({ timeout: 5000 });
        await aarav.waitForTimeout(1200);
      }
    });
  }
  await step(aarav, "guided", async () => {
    await fromCard(aarav, "Story with choices", "Finding a lost robot in a night market", null, /\/story\//);
    const waits: number[] = [];
    for (let parts = 0; parts < 12; parts++) {
      const began = Date.now();
      const two = aarav.locator(".wt-two button:not([disabled])");
      await Promise.race([two.first().waitFor({ timeout: 90_000 }), aarav.locator(".wt-the-end").waitFor({ timeout: 90_000 })]);
      waits.push((Date.now() - began) / 1000);
      if (await aarav.locator(".wt-the-end").count()) break;
      assert.equal(await aarav.locator(".wt-two button").count(), 2);
      if (parts === 1) await aarav.screenshot({ path: `${pictures}/guided-part.png` });
      // Reading takes a person some time. This gives the next parts the same chance.
      await aarav.waitForTimeout(6000);
      const before = await aarav.locator(".wt-typed").innerText();
      await two.nth(parts % 2 && (await two.count()) > 1 ? 1 : 0).click();
      await aarav.waitForFunction(`document.querySelector(".wt-typed")?.textContent !== ${JSON.stringify(before)}`, null, { timeout: 90_000 });
    }
    await aarav.locator(".wt-the-end").waitFor();
    return `${waits.length} parts, waits in seconds: ${waits.map((each) => each.toFixed(1)).join(", ")}`;
  });
  await step(aarav, "discover", () => fromCard(aarav, "Discover", "Would a bowling ball or a balloon land first on Mars?", null, /\/open\//));
  await step(aarav, "make", () => fromCard(aarav, "Make something", "A thank you card for my teacher who loves cats", null, /\/open\//));

  await step(aarav, "formula", async () => {
    await fromCard(aarav, "Discover", "How do planes stay up in the air?", null, /\/open\//);
    await aarav.locator(".wt-engine input[type=range]").first().waitFor();
  });
  await step(aarav, "facts", async () => {
    await fromCard(aarav, "Discover", "Tell me about the blue whale", null, /\/open\//);
    await aarav.locator(".wt-facts").waitFor();
  });
  await step(aarav, "app", async () => {
    await aarav.goto(`${address}/explore`);
    await aarav.getByRole("button", { name: "Make your own app" }).click();
    const sheet = aarav.getByRole("dialog");
    await sheet.locator("textarea").fill("Only things about planets");
    await sheet.getByRole("button", { name: "Make it" }).click();
    await aarav.waitForURL(/\/app\//, { timeout: 180_000 });
    const title = await aarav.getByRole("heading", { level: 1 }).innerText();
    const here = aarav.url();
    await aarav.screenshot({ path: `${pictures}/app-first.png` });
    const box = aarav.getByRole("textbox", { name: /Ask for something about/ });
    await box.fill("How long is a year on Neptune?");
    await aarav.getByRole("button", { name: "Add it" }).click();
    await aarav.getByRole("main").locator("article").nth(1).waitFor({ timeout: 180_000 });
    assert.equal(aarav.url(), here);
    // Something that doesn't belong is offered on its own.
    await box.fill("A birthday card for my grandma with flowers on it");
    await aarav.getByRole("button", { name: "Add it" }).click();
    await aarav.getByRole("button", { name: "Make it on its own" }).waitFor({ timeout: 60_000 });
    await aarav.screenshot({ path: `${pictures}/app-outside.png` });
    await aarav.keyboard.press("Escape");
    await aarav.goto(address);
    await aarav.getByRole("navigation", { name: "Apps" }).getByRole("link", { name: title }).waitFor();
    return `“${title}”`;
  });

  const emma = await enter("Emma");
  const ask = async (page: Page, words: string) => {
    await page.goto(address);
    await page.getByRole("button", { name: "Ask", exact: true }).click();
    await page.getByRole("dialog").locator("textarea").fill(words);
    await page.getByRole("button", { name: "Make it" }).click();
    // It may first offer something the family already has. Both answers are right.
    const anew = page.getByRole("dialog").getByRole("button", { name: "Make a new one" });
    await Promise.race([page.waitForURL(/\/(open|story)\//, { timeout: 120_000 }), anew.waitFor({ timeout: 120_000 })]);
    if (await anew.count()) await anew.click();
    await page.waitForURL(/\/(open|story)\//, { timeout: 120_000 });
  };
  await step(emma, "module-vote", () => ask(emma, "A vote for where we go on holiday: Goa, Kerala or the mountains, shared with everyone"));
  await step(emma, "module-dream", () => ask(emma, "Saving for a trip to Japan, with how far along we are and the steps to take"));
  await step(emma, "module-rent", () => ask(emma, "What if our rent changes?"));
  await step(emma, "chat-ask", async () => {
    await emma.goto(`${address}/family`);
    await emma.getByLabel("Who to talk to").getByRole("button", { name: "Sunday lunch" }).click();
    await emma.getByRole("button", { name: "Ask WidToday to make something here" }).click();
    await emma.getByRole("dialog").locator("textarea").fill("A shopping list for Sunday lunch");
    await emma.getByRole("button", { name: "Make it" }).click();
    await emma.getByText("WidToday", { exact: true }).waitFor({ timeout: 120_000 });
  });
} finally {
  await browser.close();
  server.kill();
  for (const each of new Set(problems)) console.error(`PROBLEM  ${each}`);
}
process.exitCode = failed || problems.length ? 1 : 0;
