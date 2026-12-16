import { execFile } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { expect, it } from "vitest";
import { connect } from "@/server/platform/database";

it("refuses a second program opening the same in-app database", async () => {
  const folder = path.join(mkdtempSync(path.join(tmpdir(), "widtoday-")), "db");
  const command = () =>
    promisify(execFile)(process.execPath, ["--import", "tsx", "scripts/migrate.ts"], {
      env: { ...process.env, DATABASE_URL: folder },
    });
  const first = await connect(folder);
  await expect(command()).rejects.toThrow(/already using this database/);
  await first.close();
  expect((await command()).stdout).toContain("up to date");
}, 30_000);
