/**
 * Opens every saved version in a copy of a database and shows it with today's components, the way a
 * person would open it. Use it on the sample family's own database, never a real one.
 *
 *   npm run check:saved -- [database folder]      (.data/mock by default)
 */
import { cpSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { renderToString } from "react-dom/server";
import { Renderer } from "@openuidev/react-lang";
import { moduleLibrary } from "@/components/library";
import { lifeLibrary } from "@/components/life/libraries";
import { connect, isPostgresAddress } from "@/server/platform/database";
import { rendersToday } from "@/server/programs/check";
import { programs, programVersions } from "@/server/programs/tables";
import { eq } from "drizzle-orm";
import { isLife } from "@/shared/life";
import type { LibraryId } from "@/shared/experiences";

const given = process.argv[2] ?? ".data/mock";
if (isPostgresAddress(given)) throw new Error("Give a database folder. This only ever opens a copy of one.");
const copy = join(mkdtempSync(join(tmpdir(), "widtoday-saved-")), "db");
cpSync(given, copy, { recursive: true });
const connection = await connect(copy);
const rows = await connection.db.select({ id: programVersions.programId, version: programVersions.version, source: programVersions.source, uses: programs.uses, title: programs.title, kind: programs.kind }).from(programVersions).innerJoin(programs, eq(programs.id, programVersions.programId));

let shown = 0;
const failed: string[] = [];
const byLibrary = new Map<string, number>();
let pages = 0;
for (const row of rows) {
  // Homes and apps are arranged by the app itself, in the page library, not written by the AI.
  if (row.kind !== "module") {
    pages++;
    continue;
  }
  const library = row.uses as LibraryId;
  byLibrary.set(library, (byLibrary.get(library) ?? 0) + 1);
  const problems = rendersToday(row.source, library);
  if (problems.length) {
    failed.push(`${row.title} v${row.version} (${library}): ${problems.map((each) => each.message).join(" ")}`);
    continue;
  }
  // The 2D screens are drawn here too. Experiences draw with their engines in a browser.
  if (library === "module" || isLife(library)) {
    try {
      const html = renderToString(<Renderer library={(library === "module" ? moduleLibrary("INR") : lifeLibrary(library, "INR")) as never} response={row.source} isStreaming={false} toolProvider={{}} />);
      if (!html.trim()) throw new Error("nothing was drawn");
    } catch (error) {
      failed.push(`${row.title} v${row.version} (${library}): ${(error as Error).message}`);
      continue;
    }
  }
  shown++;
}
await connection.close();
rmSync(copy, { recursive: true, force: true });
console.log(`Opened ${shown} of ${rows.length - pages} saved module versions (and left ${pages} pages and apps to the page library) with today's components: ${[...byLibrary].map(([library, count]) => `${library} ${count}`).join(", ")}.`);
for (const each of failed) console.log(`  FAILED  ${each}`);
process.exitCode = failed.length ? 1 : 0;
