/**
 * Opens a home saved by an earlier proof run, first with no AI set up and then with a key the AI
 * service refuses. Saved screens must keep working, and every failure must be said plainly.
 * Usage: node --env-file=.env.local --import tsx tests/browser/ai-off.ts <run folder>
 */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import path from "node:path";
import { chromium } from "@playwright/test";
import { eq } from "drizzle-orm";
import { signIn } from "@/server/people";
import { people } from "@/server/people/tables";
import { connect } from "@/server/platform/database";

const folder = path.resolve(process.argv[2]!);
const databaseFolder = path.join(folder, "db");
const { db, migrate, close } = await connect(databaseFolder);
await migrate();
const [emma] = await db.select().from(people).where(eq(people.name, "Emma"));
const secrets = [await signIn(db, emma!.id, "One"), await signIn(db, emma!.id, "Two")].map((each) => each.secret);
await close();

const address = "http://localhost:3108";
const browser = await chromium.launch();

async function visit(name: string, settings: Record<string, string>, secret: string, expected: RegExp, detail: RegExp) {
  const server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", "3108"], {
    env: { ...process.env, DATABASE_URL: databaseFolder, ...settings },
    stdio: "ignore",
  });
  try {
    for (let tries = 0; tries < 60 && !(await fetch(address).then((each) => each.ok, () => false)); tries++) {
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
    const context = await browser.newContext({ viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true });
    await context.addCookies([{ name: "widtoday", value: secret, url: address, httpOnly: true }]);
    const page = await context.newPage();
    page.setDefaultTimeout(15_000);
    await page.goto(address);
    const row = page.getByRole("checkbox", { name: "Bread" });
    await row.waitFor();
    const before = await row.isChecked();
    await row.click();
    await page.getByRole("checkbox", { name: "Bread", checked: !before }).waitFor();
    console.log(`ok  ${name}: a saved screen opened, loaded its records and saved a tick`);

    await page.getByRole("button", { name: "Ask", exact: true }).click();
    await page.locator("dialog textarea").fill("A list of films");
    await page.getByRole("button", { name: "Make it" }).click();
    const notice = page.getByRole("alert").filter({ hasText: expected });
    await notice.waitFor({ timeout: 60_000 });
    await notice.getByText("What went wrong").click();
    const words = (await notice.innerText()).replace(/\s+/g, " ");
    assert.match(words, detail);
    console.log(`ok  ${name}: it says "${words}"`);
    await page.screenshot({ path: path.join(folder, `${name.replaceAll(" ", "-")}.png`) });
  } finally {
    const gone = new Promise((resolve) => server.once("exit", resolve));
    server.kill();
    await gone;
  }
}

try {
  // Set to nothing, so the settings file can't fill them in.
  await visit("no AI", { MODEL_BASE_URL: "", MODEL_API_KEY: "" }, secrets[0]!, /isn't set up yet/, /No model is set up/);
  await visit("refused key", { MODEL_API_KEY: "not-a-real-key" }, secrets[1]!, /didn't accept WidToday's key/, /error 40[13]/);
} finally {
  await browser.close();
}
