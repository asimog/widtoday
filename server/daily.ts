import { tidyFiles } from "@/server/files";
import { tidyJobs } from "@/server/jobs";
import { logFailure } from "@/server/log";
import { tidyRequests } from "@/server/permissions/guard";

/**
 * The once-a-day tidy. Each part runs even if another fails, and every failure is named in the
 * answer, so the host's log shows it. Nothing anyone is waiting for may depend on this.
 */
export async function dailyTidy() {
  const parts = { files: tidyFiles, requests: tidyRequests, jobs: tidyJobs };
  const done: Record<string, unknown> = {};
  const failed: string[] = [];
  for (const [name, run] of Object.entries(parts)) {
    try {
      const result = await run();
      done[name] = result;
      if (typeof result === "object" && result && "failed" in result && result.failed) failed.push(name);
    } catch (error) {
      failed.push(name);
      logFailure(`The daily tidy of ${name}`, error);
    }
  }
  return { done, failed };
}
