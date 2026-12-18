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
const ownerLink = linkIn(command("scripts/owner-link.ts", "Nora", "--currency", "INR", "--time-zone", "Asia/Kolkata"));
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

  const nora = await device();
  await nora.goto(ownerLink);
  await picture(nora, "1-join");
  await enter(nora, ownerLink, "Nora");
  await stranger.goto(ownerLink);
  await stranger.getByRole("heading", { name: "This link doesn't work any more" }).waitFor();
  step("The owner link worked once, and not again");

  await nora.getByRole("button", { name: "More" }).click();
  await nora.getByRole("link", { name: "People" }).click();
  const add = async (name: string, role: string) => {
    await nora.getByLabel("Name", { exact: true }).fill(name);
    await nora.getByLabel("They are").selectOption(role);
    await nora.getByRole("button", { name: "Add and make a link" }).click();
    const shown = nora.getByRole("region", { name: `Link for ${name}` });
    await shown.waitFor();
    return shown.getByLabel("Link", { exact: true }).inputValue();
  };
  const rajLink = await add("Kabir", "owner_delegate");
  await picture(nora, "2-people");
  const aaravLink = await add("Leo", "child");
  assert.equal(await nora.getByRole("option", { name: "My partner" }).count(), 0);
  const kabir = await device();
  const leo = await device("Mozilla/5.0 (Linux; Android 16; Tablet) AppleWebKit/537.36 Chrome/160.0 Safari/537.36");
  await enter(kabir, rajLink, "Kabir");
  await enter(leo, aaravLink, "Leo");
  step("Kabir and Leo joined with their own links");

  await leo.goto(`${address}/more`);
  assert.deepEqual(await leo.getByRole("main").getByRole("listitem").allInnerTexts(), ["Find something", "Photos", "Made for you", "Put away", "Where you're signed in"]);
  const missing = await leo.goto(`${address}/no-such-page`);
  const nothing = await leo.locator("body").innerText();
  for (const path of ["/more/people", "/more/features", "/more/activity", "/more/children", "/more/house", "/more/planning"]) {
    const response = await leo.goto(address + path);
    assert.equal(response!.status(), missing!.status(), path);
    assert.equal(await leo.locator("body").innerText(), nothing, path);
  }
  step("For Leo, the household pages look exactly like pages that don't exist");

  await nora.goto(`${address}/more/features`);
  const trackers = nora.getByRole("listitem").filter({ hasText: "Trackers" });
  await trackers.getByText("Choose for one person").click();
  await trackers.getByLabel("Leo").selectOption("ask");
  await nora.waitForTimeout(800);
  await picture(nora, "3-features");
  await nora.reload();
  await trackers.getByText("Choose for one person").click();
  assert.equal(await trackers.getByLabel("Leo").inputValue(), "ask");
  step("Nora set trackers to ask first for Leo");

  const ask = (page: Page, words: string) => askWidToday(page, address, words);
  await leo.goto(address);
  await ask(leo, "Track the books I read");
  await leo.getByText("needs to say yes first").waitFor({ timeout: 60_000 });
  await leo.goto(address);
  await leo.getByText("Waiting for a yes").waitFor();
  await picture(leo, "4-waiting");
  step("Leo asked for a tracker, and was told it needs a yes");

  await kabir.reload();
  await kabir.getByText("Leo would like to ask for “Track the books I read”").waitFor();
  await kabir.getByLabel("A note for Leo").fill("Tell me about your favourite");
  await picture(kabir, "5-question");
  await kabir.getByRole("button", { name: "Yes, this once" }).click();
  await kabir.getByText("Leo would like to").waitFor({ state: "detached" });
  await nora.goto(address);
  assert.equal(await nora.getByText("Leo would like to").count(), 0);
  step("Kabir said yes, and Nora is no longer asked");

  await leo.reload();
  await leo.getByText("Kabir said yes").waitFor();
  await leo.getByText("Tell me about your favourite").waitFor();
  await picture(leo, "6-yes");
  await leo.getByRole("button", { name: "Make it" }).first().click();
  const box = leo.locator(".wt-panel:not([data-writing] *) input").first();
  await box.waitFor({ timeout: 90_000 });
  assert.match(new URL(leo.url()).pathname, /^\/chat\//, "What was made should open by itself.");
  await box.fill("Tintin in Tibet");
  await leo.getByRole("button", { name: "What you can do here" }).click();
  await leo.getByRole("button", { name: "Add to my home" }).click();
  await leo.getByText("It's on your home now.").waitFor();
  await leo.getByRole("button", { name: "Home", exact: true }).click();
  await leo.getByRole("heading", { name: "Leo's home" }).waitFor();
  assert.equal(await leo.locator(".wt-panel input").first().inputValue(), "Tintin in Tibet", "Typed words were lost when the screen moved to the home.");
  await leo.locator('.wt-panel .wt-button[data-style="main"]').first().click();
  await leo.locator(".wt-panel").getByText("Tintin in Tibet").first().waitFor();
  await picture(leo, "7-made");
  step("Leo made it with the yes, and recorded a book without asking again");
  await nora.reload();
  assert.equal(await nora.getByText(/Tintin|books/i).count(), 0);
  step("Neither Nora nor Kabir can see what he made");

  await nora.goto(`${address}/more/people`);
  const card = nora.getByRole("listitem").filter({ hasText: "Leo" });
  await card.getByRole("button", { name: "Make a link" }).click();
  const second = await nora.getByRole("region", { name: "Link for Leo" }).getByLabel("Link", { exact: true }).inputValue();
  const other = await device("Mozilla/5.0 (iPhone; CPU iPhone OS 20_0 like Mac OS X) AppleWebKit/605.1 Version/20.0 Mobile Safari/604.1");
  await enter(other, second, "Leo");
  await leo.reload();
  await leo.getByText("Someone signed in as you").waitFor();
  await leo.getByText("iPhone, Safari").waitFor();
  await picture(leo, "8-new-device");
  await leo.getByRole("link", { name: "sign it out" }).click();
  await leo.getByRole("button", { name: "Sign out of iPhone, Safari" }).click();
  await leo.getByRole("heading", { name: "iPhone, Safari" }).waitFor({ state: "detached" });
  await other.reload();
  await other.getByText("Open the link you were given").waitFor();
  step("Leo was told about a new device and signed it out");

  await leo.goto(address);
  await leo.locator(".wt-panel input").first().fill("Half a title");
  await card.getByRole("button", { name: "Pause", exact: true }).click();
  await nora.getByRole("button", { name: "Pause Leo" }).click();
  await card.getByText("Paused").waitFor();
  await leo.locator('.wt-panel .wt-button[data-style="main"]').first().click();
  await leo.getByText("You're signed out on this device").waitFor();
  await leo.reload();
  await leo.getByText("Open the link you were given").waitFor();
  step("Pausing Leo stopped the screen he already had open");

  await nora.goto(`${address}/more/features`);
  await nora.getByRole("listitem").filter({ hasText: "Make your own modules" }).getByLabel("Everyone").selectOption("off");
  await nora.waitForTimeout(800);
  await kabir.reload();
  await kabir.getByRole("heading", { name: "Kabir's home" }).waitFor();
  assert.equal(await askBar(kabir).count(), 0);
  step("With making modules turned off, the bar to ask for something is gone");

  await nora.getByRole("navigation").getByRole("button", { name: "More" }).click();
  await nora.getByRole("link", { name: "What has happened" }).click();
  await nora.getByRole("heading", { name: "What has happened" }).waitFor();
  const log = await nora.getByRole("main").innerText();
  assert.match(log, /Nora paused Leo/);
  assert.match(log, /Kabir said yes to Leo/);
  assert.doesNotMatch(log, /books|Tintin|favourite/i);
  await picture(nora, "9-activity");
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
