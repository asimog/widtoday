/** Loads the made-up family into its own database, then opens WidToday with it. Your own home is never touched. */
import { spawn, spawnSync } from "node:child_process";

const port = process.env.PORT ?? "3112";
const env = { ...process.env, DATABASE_URL: ".data/mock", SAMPLE_FAMILY: "on", APP_ADDRESS: `http://localhost:${port}` };
const ready = spawnSync(process.execPath, ["--import", "tsx", "mock/family.ts", ".data/mock"], { env, stdio: "inherit" });
if (ready.status) process.exit(ready.status);
console.log(`
Open http://localhost:${port} for a copy of your own, with a row of faces to switch between. The links above open the starting family itself.
`);
spawn(process.execPath, ["node_modules/next/dist/bin/next", process.argv[2] ?? "start", "-p", port], { env, stdio: "inherit" });
