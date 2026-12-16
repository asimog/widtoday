import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { env } from "@/config/env";

/** Testing only. Does nothing unless AI_RUNS_FOLDER is set, because an answer can hold family content. */
export function keepRun(run: { jobId: string }) {
  const { aiRunsFolder } = env();
  if (!aiRunsFolder) return;
  mkdirSync(aiRunsFolder, { recursive: true });
  writeFileSync(path.join(aiRunsFolder, `${run.jobId}.json`), JSON.stringify(run, null, 2));
}
