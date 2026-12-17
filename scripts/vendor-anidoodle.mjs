/**
 * Makes vendor/anidoodle/anidoodle.mjs from a copy of github.com/alexgreensh/anidoodle (Apache 2.0).
 * Only needed to bring in a newer version:
 *
 *   git clone https://github.com/alexgreensh/anidoodle /somewhere
 *   node scripts/vendor-anidoodle.mjs /somewhere
 */
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync } from "node:fs";
import path from "node:path";
import { build } from "esbuild";

const from = process.argv[2];
if (!from) throw new Error("Say where the copy of anidoodle is.");
const core = path.join(from, "plugins/anidoodle/skills/anidoodle/engine/src/canvas-core");
const commit = execFileSync("git", ["-C", from, "log", "-1", "--format=%H"], { encoding: "utf8" }).trim();
const take = (names, file) => `export { ${names} } from ${JSON.stringify(`./${file}`)};`;

mkdirSync("vendor/anidoodle", { recursive: true });
await build({
  stdin: {
    resolveDir: core,
    loader: "ts",
    contents: [
      take("Gfx, PENCIL, rng", "core"),
      take("camera, project, apply", "character/math3"),
      take("toPart", "character/build"),
      take("CANON, headsForAge, eyeLineForAge", "character/human/canon"),
      take("ADULT_BODY, CHILD_BODY, blob", "character/human/mannequin"),
      take("ADULT_HEAD, CHILD_HEAD, EXPRESSIONS, hairCap, onFace", "character/human/head"),
      take("assemble, build, rigFor", "character/human/figure"),
      take("coatBody, sleeve, trouserLeg", "character/human/clothing"),
      take("blouse, neckline, shorts, softSleeve", "characters/theo/wardrobe"),
      take("SIDES, dimsFromCanon", "character/human/skeleton"),
      take("contrapposto, reach, stand", "character/human/balance"),
      take("planWalk, walkAt", "character/human/walk"),
      take("renderStorybook", "character/render/storybook"),
      take("renderMarker", "character/render/marker"),
      take("renderPixel", "character/render/pixel"),
      take("renderPencil", "character/render/pencil"),
      take("renderWoodcut", "character/render/woodcut"),
      take("renderSumi", "character/render/sumi"),
      take("renderScratch", "character/render/scratch"),
    ].join("\n"),
  },
  bundle: true,
  format: "esm",
  target: "es2022",
  treeShaking: true,
  minifyWhitespace: true,
  outfile: "vendor/anidoodle/anidoodle.mjs",
  banner: { js: `/* anidoodle, commit ${commit}. Copyright its authors. Apache License 2.0: see LICENSE beside this file. Bundled without changes by scripts/vendor-anidoodle.mjs. */` },
});
copyFileSync(path.join(from, "LICENSE"), "vendor/anidoodle/LICENSE");
console.log(`Made from ${commit}.`);
