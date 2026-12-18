import { globSync, readFileSync } from "node:fs";
import { ESLint } from "eslint";
import { describe, expect, it } from "vitest";

const APP_FILES = globSync("{app,agent,components,server,shared,config}/**/*.{ts,tsx,css}");
const SOURCE_FILES = globSync("{app,agent,components,server,shared,config,scripts}/**/*.{ts,tsx}");
const PROVIDERS = /nebius|thesys|supabase|vercel|\bneon\b|elevenlabs|deepseek|cloudflare/i;
const SAMPLE_FAMILY = /\b(Emma|Raj|Aarav|Lila|Meera|Anita|Desai|Rao|Biscuit|Mira|Dadi|Tom|red bicycle)\b/;

describe("provider names", () => {
  it("appear only in config/env.ts", () => {
    expect(APP_FILES.length).toBeGreaterThan(0);
    const found = APP_FILES.map((file) => file.replaceAll("\\", "/"))
      .filter((file) => file !== "config/env.ts")
      .filter((file) => PROVIDERS.test(readFileSync(file, "utf8")));
    expect(found).toEqual([]);
  });
});

describe("sample family names and examples", () => {
  it("never appear in app or script source files", () => {
    expect(SOURCE_FILES.length).toBeGreaterThan(0);
    const found = SOURCE_FILES.map((file) => file.replaceAll("\\", "/"))
      .filter((file) => SAMPLE_FAMILY.test(readFileSync(file, "utf8")));
    expect(found).toEqual([]);
  });
});

// The first check loads every lint rule, which is slow on a busy computer.
describe("folder rules", { timeout: 30_000 }, () => {
  const eslint = new ESLint();
  const brokenRules = async (filePath: string, code: string) => {
    const [result] = await eslint.lintText(code, { filePath });
    return result!.messages.map((message) => message.ruleId);
  };

  it.each([
    ["sample data in the app", "server/people/a.ts", 'import "@/mock/family";'],
    ["sample data by a relative path", "app/a.ts", 'import "../mock/family";'],
    ["another part's tables", "server/jobs/a.ts", 'import "@/server/people/tables";'],
    ["another part's tables by a relative path", "server/jobs/a.ts", 'import "../people/tables";'],
    ["server code in a component", "components/basic/a.tsx", 'import "@/server/people";'],
    ["settings in a component", "components/a.tsx", 'import "../config/env";'],
    ["the full tool list in a component", "components/a.tsx", 'import "@/shared/tools";'],
    ["the agent in shared shapes", "shared/a.ts", 'import "@/agent/run";'],
  ])("refuse %s", async (_, file, code) => {
    expect(await brokenRules(file, code)).toContain("no-restricted-imports");
  });

  it("refuse reading the environment outside config/env.ts", async () => {
    const code = "export const key = process.env.MODEL_API_KEY;";
    expect(await brokenRules("server/a.ts", code)).toContain("no-restricted-properties");
    expect(await brokenRules("config/env.ts", code)).not.toContain("no-restricted-properties");
  });

  it("let a part use its own tables", async () => {
    expect(await brokenRules("server/people/a.ts", 'import "./tables";')).toEqual([]);
  });
});
