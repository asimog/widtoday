import { describe, expect, it } from "vitest";
import { PUBLIC_MODEL_ADDRESS, parseEnv, readSetting } from "@/config/env";
import { readLimits } from "@/config/limits";
import { kindOf, safely } from "@/server/log";

describe("settings", () => {
  it("starts with nothing set: local folders, live updates for chats only, no services", () => {
    expect(parseEnv({})).toEqual({
      databaseUrl: ".data/db",
      filesUrl: ".data/files",
      filesAccess: null,
      dataKey: null,
      dailyKey: null,
      setupKey: null,
      appAddress: "http://localhost:3000",
      pictures: null,
      narration: null,
      liveUpdates: "chats",
      openuiDebugger: true,
      aiRunsFolder: null,
      models: null,
      repair: null,
      search: null,
      searchServer: null,
      firecrawl: null,
    });
  });

  it("treats a blank key as missing, so the service stays off", () => {
    const given = { MODEL_BASE_URL: PUBLIC_MODEL_ADDRESS, MODEL_STRONG: "big", MODEL_API_KEY: "  " };
    expect(parseEnv(given).models).toBeNull();
  });

  it("uses the strong model when no fast one is named", () => {
    const given = { MODEL_BASE_URL: PUBLIC_MODEL_ADDRESS, MODEL_STRONG: "big", MODEL_API_KEY: "k" };
    expect(parseEnv(given).models).toMatchObject({ strong: { id: "big" }, fast: { id: "big" } });
  });

  it("uses a host's own database name only when ours is missing", () => {
    expect(readSetting("DATABASE_URL", { POSTGRES_URL: "postgres://host" })).toBe("postgres://host");
    expect(readSetting("DATABASE_URL", { POSTGRES_URL: "postgres://host", DATABASE_URL: "ours" })).toBe("ours");
  });

  it("reads prices as dollars for a million tokens", () => {
    const given = { MODEL_BASE_URL: PUBLIC_MODEL_ADDRESS, MODEL_STRONG: "big", MODEL_API_KEY: "k" };
    expect(parseEnv({ ...given, MODEL_STRONG_PRICE: "0.30/0.006/1.20" }).models?.strong.price).toEqual({
      input: 0.3,
      cached: 0.006,
      output: 1.2,
    });
    expect(() => parseEnv({ ...given, MODEL_STRONG_PRICE: "cheap" })).toThrow(/MODEL_STRONG_PRICE/);
  });

  it("uses the public model endpoint when none is named, and refuses any other, such as a dedicated one", () => {
    expect(parseEnv({ MODEL_STRONG: "big", MODEL_API_KEY: "k" }).models?.baseUrl).toBe(PUBLIC_MODEL_ADDRESS);
    expect(parseEnv({ MODEL_BASE_URL: `${PUBLIC_MODEL_ADDRESS}/`, MODEL_STRONG: "big", MODEL_API_KEY: "k" }).models?.baseUrl).toBe(PUBLIC_MODEL_ADDRESS);
    expect(() => parseEnv({ MODEL_BASE_URL: "https://ai.example/v1", MODEL_STRONG: "big", MODEL_API_KEY: "k" })).toThrow(/MODEL_BASE_URL/);
  });

  it("gives each job its own reasoning level, falling back to the one for all", () => {
    const given = { MODEL_STRONG: "big", MODEL_API_KEY: "k", MODEL_REASONING: "low", MODEL_REASONING_SCREEN: "high" };
    expect(parseEnv(given).models?.reasoning).toMatchObject({ screen: "high", change: "low", sort: "low", planner: "low" });
    expect(parseEnv({ MODEL_STRONG: "big", MODEL_API_KEY: "k" }).models?.reasoning.screen).toBeUndefined();
    expect(() => parseEnv({ ...given, MODEL_REASONING_DO: "lots" })).toThrow(/MODEL_REASONING_DO/);
  });

  it("names a wrong setting without showing its value", () => {
    const read = () => parseEnv({ MODEL_BASE_URL: "secret-pasted-in-the-wrong-place" });
    expect(read).toThrow(/MODEL_BASE_URL/);
    expect(read).not.toThrow(/secret/);
  });
});

describe("limits", () => {
  const read = (given: Record<string, string>) => readLimits((name) => given[name]);

  it("has no spending limit until someone sets one", () => {
    expect(read({})).toMatchObject({ aiTestSpend: null, aiMonthlySpend: null, aiToolSteps: 8 });
  });

  it("takes overrides from settings", () => {
    const given = { AI_TEST_SPEND_LIMIT: "5", PHOTO_KEEP_ORIGINALS: "true", AI_TOOL_STEPS: "4" };
    expect(read(given)).toMatchObject({ aiTestSpend: 5, photoKeepOriginals: true, aiToolSteps: 4 });
  });

  it.each([["AI_TOOL_STEPS", "0"], ["AI_TEST_SPEND_LIMIT", "lots"], ["STORAGE_WARNING_SHARE", "80"]])(
    "refuses %s=%s",
    (name, value) => expect(() => read({ [name]: value })).toThrow(name),
  );
});

describe("logs", () => {
  it("say what kind of failure it was, and never what a family wrote", async () => {
    const cause = Object.assign(new Error('invalid input: "Grandad\'s diagnosis"'), { code: "22P02" });
    const error = new Error("Failed query: insert ... params: Grandad's diagnosis", { cause });
    expect(kindOf(error)).toBe("Error 22P02");
    await expect(safely("Saving", async () => Promise.reject(error))).rejects.toThrow(/^Saving failed: Error 22P02$/);
  });
});

describe("what a request means", () => {
  it("puts plain additions into records someone has, and still makes what they ask to see", async () => {
    const { meantToDo } = await import("@/agent/understand");
    const kept = new Set(["lists", "expenses"]);
    expect(meantToDo("Add bread to the shopping list", "make", ["lists"], kept)).toBe(true);
    expect(meantToDo("spent 450 on vegetables today", "make", ["expenses"], kept)).toBe(true);
    expect(meantToDo("Add a chart of our spending", "make", ["expenses"], kept)).toBe(false);
    expect(meantToDo("Add bread to the shopping list", "make", ["lists"], new Set())).toBe(false);
    expect(meantToDo("Add bread", "change", ["lists"], kept)).toBe(false);
  });
});
