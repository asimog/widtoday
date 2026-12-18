/**
 * Sets up a new home the way a family would, in real browsers: the owner link, adding people, joining,
 * asking an adult, pausing, devices. One step uses the real AI.
 *
 * Usage: npm run test:browser -- [address of an empty Postgres database]
 */
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import { type Page } from "@playwright/test";
import { askBar, askWidToday, launchBrowser } from "./launch";

const databaseUrl = process.argv[2] ?? `.data/browser/db-${Date.now()}`;
const PORT = 3109;
const address = `http://localhost:${PORT}`;
const pictures = ".data/browser/people";
mkdirSync(pictures, { recursive: true });
const env = { ...process.env, DATABASE_URL: databaseUrl, APP_ADDRESS: address };
const command = (script: string, ...given: string[]) =>
  execFileSync(process.execPath, ["--import", "tsx", script, ...given], { env, encoding: "utf8" });

const step = (words: string) => console.log(`ok  ${words}`);
const linkIn = (text: string) => /http\S+\/join\/\S+/.exec(text)![0];

command("scripts/migrate.ts");
const ownerLink = linkIn(command("scripts/owner-link.ts", "Emma", "--currency", "INR", "--time-zone", "Asia/Kolkata"));
step("The owner-link command set up a new home");

const server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", String(PORT)], { env, stdio: "ignore" });
const browser = await launchBrowser();
try {
  for (let tries = 0; tries < 60 && !(await fetch(address).then((each) => each.ok, () => false)); tries++) {
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  const device = async (userAgent?: string) => {
    const context = await browser.newContext({ viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true, userAgent });
    const page = await context.newPage();
    page.setDefaultTimeout(15_000);
    return page;
  };
  const picture = (page: Page, name: string) => page.screenshot({ path: `${pictures}/${name}.png`, fullPage: true });
  const enter = async (page: Page, link: string, name: string) => {
    await page.goto(link);
    await page.getByRole("heading", { name: `Hello, ${name}` }).waitFor();
    await page.getByRole("button", { name: "Open my home" }).click();
    await page.getByRole("heading", { name: `${name}'s home` }).waitFor();
  };

  const stranger = await device();
  await stranger.goto(address);
  await stranger.getByText("Open the link you were given").waitFor();
  for (const path of ["/more", "/more/people", "/more/devices"]) {
    await stranger.goto(address + path);
    await stranger.getByText("Open the link you were given").waitFor();
    assert.equal(await stranger.getByRole("navigation").count() + (await stranger.getByRole("listitem").count()), 0, path);
  }
  step("Someone without a link sees nothing");

  const emma = await device();
  await emma.goto(ownerLink);
  await picture(emma, "1-join");
  await enter(emma, ownerLink, "Emma");
  await stranger.goto(ownerLink);
  await stranger.getByRole("heading", { name: "This link doesn't work any more" }).waitFor();
  step("The owner link worked once, and not again");

  await emma.getByRole("button", { name: "More" }).click();
  await emma.getByRole("link", { name: "People" }).click();
  const add = async (name: string, role: string) => {
    await emma.getByLabel("Name", { exact: true }).fill(name);
    await emma.getByLabel("They are").selectOption(role);
    await emma.getByRole("button", { name: "Add and make a link" }).click();
    const shown = emma.getByRole("region", { name: `Link for ${name}` });
    await shown.waitFor();
    return shown.getByLabel("Link", { exact: true }).inputValue();
  };
  const rajLink = await add("Raj", "owner_delegate");
  await picture(emma, "2-people");
  const aaravLink = await add("Aarav", "child");
  assert.equal(await emma.getByRole("option", { name: "My partner" }).count(), 0);
  const raj = await device();
  const aarav = await device("Mozilla/5.0 (Linux; Android 16; Tablet) AppleWebKit/537.36 Chrome/160.0 Safari/537.36");
  await enter(raj, rajLink, "Raj");
  await enter(aarav, aaravLink, "Aarav");
  step("Raj and Aarav joined with their own links");

  await aarav.goto(`${address}/more`);
  assert.deepEqual(await aarav.getByRole("main").getByRole("listitem").allInnerTexts(), ["Find something", "Photos", "Made for you", "Put away", "Where you're signed in"]);
  const missing = await aarav.goto(`${address}/no-such-page`);
  const nothing = await aarav.locator("body").innerText();
  for (const path of ["/more/people", "/more/features", "/more/activity", "/more/children", "/more/house", "/more/planning"]) {
    const response = await aarav.goto(address + path);
    assert.equal(response!.status(), missing!.status(), path);
    assert.equal(await aarav.locator("body").innerText(), nothing, path);
  }
  step("For Aarav, the household pages look exactly like pages that don't exist");

  await emma.goto(`${address}/more/features`);
  const trackers = emma.getByRole("listitem").filter({ hasText: "Trackers" });
  await trackers.getByText("Choose for one person").click();
  await trackers.getByLabel("Aarav").selectOption("ask");
  await emma.waitForTimeout(800);
  await picture(emma, "3-features");
  await emma.reload();
  await trackers.getByText("Choose for one person").click();
  assert.equal(await trackers.getByLabel("Aarav").inputValue(), "ask");
  step("Emma set trackers to ask first for Aarav");

  const ask = (page: Page, words: string) => askWidToday(page, address, words);
  await aarav.goto(address);
  await ask(aarav, "Track the books I read");
  await aarav.getByText("needs to say yes first").waitFor({ timeout: 60_000 });
  await aarav.goto(address);
  await aarav.getByText("Waiting for a yes").waitFor();
  await picture(aarav, "4-waiting");
  step("Aarav asked for a tracker, and was told it needs a yes");

  await raj.reload();
  await raj.getByText("Aarav would like to ask for “Track the books I read”").waitFor();
  await raj.getByLabel("A note for Aarav").fill("Tell me about your favourite");
  await picture(raj, "5-question");
  await raj.getByRole("button", { name: "Yes, this once" }).click();
  await raj.getByText("Aarav would like to").waitFor({ state: "detached" });
  await emma.goto(address);
  assert.equal(await emma.getByText("Aarav would like to").count(), 0);
  step("Raj said yes, and Emma is no longer asked");

  await aarav.reload();
  await aarav.getByText("Raj said yes").waitFor();
  await aarav.getByText("Tell me about your favourite").waitFor();
  await picture(aarav, "6-yes");
  await aarav.getByRole("button", { name: "Make it" }).first().click();
  const box = aarav.locator(".wt-panel:not([data-writing] *) input").first();
  await box.waitFor({ timeout: 90_000 });
  assert.match(new URL(aarav.url()).pathname, /^\/chat\//, "What was made should open by itself.");
  await box.fill("Tintin in Tibet");
  await aarav.getByRole("button", { name: "What you can do here" }).click();
  await aarav.getByRole("button", { name: "Add to my home" }).click();
  await aarav.getByText("It's on your home now.").waitFor();
  await aarav.getByRole("button", { name: "Home", exact: true }).click();
  await aarav.getByRole("heading", { name: "Aarav's home" }).waitFor();
  assert.equal(await aarav.locator(".wt-panel input").first().inputValue(), "Tintin in Tibet", "Typed words were lost when the screen moved to the home.");
  await aarav.locator('.wt-panel .wt-button[data-style="main"]').first().click();
  await aarav.locator(".wt-panel").getByText("Tintin in Tibet").first().waitFor();
  await picture(aarav, "7-made");
  step("Aarav made it with the yes, and recorded a book without asking again");
  await emma.reload();
  assert.equal(await emma.getByText(/Tintin|books/i).count(), 0);
  step("Neither Emma nor Raj can see what he made");

  await emma.goto(`${address}/more/people`);
  const card = emma.getByRole("listitem").filter({ hasText: "Aarav" });
  await card.getByRole("button", { name: "Make a link" }).click();
  const second = await emma.getByRole("region", { name: "Link for Aarav" }).getByLabel("Link", { exact: true }).inputValue();
  const other = await device("Mozilla/5.0 (iPhone; CPU iPhone OS 20_0 like Mac OS X) AppleWebKit/605.1 Version/20.0 Mobile Safari/604.1");
  await enter(other, second, "Aarav");
  await aarav.reload();
  await aarav.getByText("Someone signed in as you").waitFor();
  await aarav.getByText("iPhone, Safari").waitFor();
  await picture(aarav, "8-new-device");
  await aarav.getByRole("link", { name: "sign it out" }).click();
  await aarav.getByRole("button", { name: "Sign out of iPhone, Safari" }).click();
  await aarav.getByRole("heading", { name: "iPhone, Safari" }).waitFor({ state: "detached" });
  await other.reload();
  await other.getByText("Open the link you were given").waitFor();
  step("Aarav was told about a new device and signed it out");

  await aarav.goto(address);
  await aarav.locator(".wt-panel input").first().fill("Half a title");
  await card.getByRole("button", { name: "Pause", exact: true }).click();
  await emma.getByRole("button", { name: "Pause Aarav" }).click();
  await card.getByText("Paused").waitFor();
  await aarav.locator('.wt-panel .wt-button[data-style="main"]').first().click();
  await aarav.getByText("You're signed out on this device").waitFor();
  await aarav.reload();
  await aarav.getByText("Open the link you were given").waitFor();
  step("Pausing Aarav stopped the screen he already had open");

  await emma.goto(`${address}/more/features`);
  await emma.getByRole("listitem").filter({ hasText: "Make your own modules" }).getByLabel("Everyone").selectOption("off");
  await emma.waitForTimeout(800);
  await raj.reload();
  await raj.getByRole("heading", { name: "Raj's home" }).waitFor();
  assert.equal(await askBar(raj).count(), 0);
  step("With making modules turned off, the bar to ask for something is gone");

  await emma.getByRole("navigation").getByRole("button", { name: "More" }).click();
  await emma.getByRole("link", { name: "What has happened" }).click();
  await emma.getByRole("heading", { name: "What has happened" }).waitFor();
  const log = await emma.getByRole("main").innerText();
  assert.match(log, /Emma paused Aarav/);
  assert.match(log, /Raj said yes to Aarav/);
  assert.doesNotMatch(log, /books|Tintin|favourite/i);
  await picture(emma, "9-activity");
  step("The activity log says what happened, without any contents");
} catch (error) {
  for (const [index, page] of browser.contexts().flatMap((context) => context.pages()).entries()) {
    await page.screenshot({ path: `${pictures}/failed-${index}.png`, fullPage: true }).catch(() => {});
  }
  throw error;
} finally {
  await browser.close();
  server.kill();
}
