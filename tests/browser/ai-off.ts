/** Opens a home saved by an earlier proof run, with no AI set up. Usage: npx tsx tests/browser/ai-off.ts <run folder> */
import { spawn } from "node:child_process";
import path from "node:path";
import { chromium } from "@playwright/test";
import { eq } from "drizzle-orm";
import { signIn } from "@/server/people";
import { people } from "@/server/people/tables";
import { connect } from "@/server/platform/database";

const folder = path.resolve(process.argv[2]!);
const databaseFolder = path.join(folder, "db");
const { db, close } = await connect(databaseFolder);
const [emma] = await db.select().from(people).where(eq(people.name, "Emma"));
const { secret } = await signIn(db, emma!.id, "AI off");
await close();

const address = "http://localhost:3108";
const server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", "3108"], {
  // Set to nothing, so the settings file can't fill them in.
  env: { ...process.env, DATABASE_URL: databaseFolder, MODEL_BASE_URL: "", MODEL_API_KEY: "", REPAIR_API_KEY: "", SEARCH_API_KEY: "" },
  stdio: "ignore",
});
const browser = await chromium.launch();
try {
  for (let tries = 0; tries < 60 && !(await fetch(address).then((each) => each.ok, () => false)); tries++) {
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  const context = await browser.newContext({ viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true });
  await context.addCookies([{ name: "widtoday", value: secret, url: address, httpOnly: true }]);
  const page = await context.newPage();
  await page.goto(address);
  const row = page.getByRole("checkbox", { name: "Bread" });
  await row.click();
  await page.getByRole("checkbox", { name: "Bread", checked: true }).waitFor({ timeout: 8000 });
  console.log("A saved screen opened, loaded its records and saved a tick with the AI off.");
  await page.getByRole("button", { name: "Ask", exact: true }).click();
  await page.locator("dialog textarea").fill("A list of films");
  await page.getByRole("button", { name: "Make it" }).click();
  console.log("Asking says:", await page.getByRole("alert").filter({ hasText: /./ }).first().innerText());
  await page.screenshot({ path: path.join(folder, "ai-off.png") });
} finally {
  await browser.close();
  server.kill();
}
