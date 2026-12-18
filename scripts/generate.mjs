/** Writes each component library's description, for the prompts and the checks. Run by dev, build and test. */
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, globSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { promisify } from "node:util";

const libraries = {
  module: "components/library.ts",
  page: "components/page-library.ts",
  book: "components/experiences/book.tsx",
  slides: "components/experiences/slides.tsx",
  dream: "components/experiences/dream.tsx",
  guided: "components/experiences/guided.tsx",
  discover: "components/experiences/discover.tsx",
  make: "components/experiences/make.tsx",
  memory: "components/experiences/memory.tsx",
  learn: "components/experiences/learn.tsx",
  // Loaded by one private page only, so no list the browser gets names it.
  plan: "components/plan/library.tsx",
  // One for each side of family life. A new file there is picked up by itself.
  ...Object.fromEntries(globSync("components/life/*.ts").map((file) => [file.replace(/^.*[\\/]|\.ts$/g, ""), file])),
};
const folder = "components/generated";
mkdirSync(folder, { recursive: true });

// Every file a library is made from. Nothing changed means nothing to do.
const inputs = globSync("{components,shared,vendor}/**/*.{ts,tsx,mjs}").filter((file) => !file.includes("generated")).sort();
const hash = createHash("sha256");
for (const file of [...inputs, "scripts/generate.mjs", "node_modules/@openuidev/react-lang/package.json"]) hash.update(file).update(readFileSync(file));
const now = hash.digest("hex");
const note = `${folder}/.made-from`;
const ready = existsSync(note) && readFileSync(note, "utf8") === now && Object.keys(libraries).every((name) => existsSync(`${folder}/${name}.spec.json`));

if (!ready) {
  const run = promisify(execFile);
  await Promise.all(
    Object.entries(libraries).map(([name, file]) =>
      run(process.execPath, ["node_modules/@openuidev/cli/dist/index.js", "generate", file, "--spec", "--out", `${folder}/${name}.spec.json`, "--no-interactive"]).catch((error) => {
        console.error(error.stderr || error.message);
        process.exit(1);
      }),
    ),
  );
  writeFileSync(note, now);
}
