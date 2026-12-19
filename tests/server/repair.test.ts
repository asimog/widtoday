import { beforeEach, describe, expect, it, vi } from "vitest";
import { MockLanguageModelV4, simulateReadableStream } from "ai/test";
import { writeExperience } from "@/agent/write";
import { mostItCanCost, type ChosenModel } from "@/server/platform/models";
import { specs } from "@/server/programs/libraries";
import { limits } from "@/config/limits";
import type { CheckWith } from "@/server/programs/check";

const { repair, reserve, settled } = vi.hoisted(() => ({ repair: vi.fn(), reserve: vi.fn(), settled: vi.fn() }));
vi.mock("@/server/platform/repair", () => ({ repairPrice: () => 0.25, repairProgram: (...args: unknown[]) => repair(...args) }));
vi.mock("@/server/jobs", () => ({
  reserve: (given: unknown) => {
    reserve(given);
    return { settle: async (cost: unknown) => settled(cost) };
  },
}));

const usage = { inputTokens: { total: 10, noCache: 10, cacheRead: 0, cacheWrite: 0 }, outputTokens: { total: 5, text: 5, reasoning: 0 } };

/** Says each answer in turn, as the model would. */
function modelOf(texts: string[]): ChosenModel {
  let at = 0;
  const fake = new MockLanguageModelV4({
    doStream: async () => {
      const text = texts[Math.min(at++, texts.length - 1)]!;
      return {
        stream: simulateReadableStream({
          chunks: [
            { type: "stream-start" as const, warnings: [] },
            { type: "text-start" as const, id: "t" },
            ...(text.match(/[\s\S]{1,40}/g) ?? []).map((delta) => ({ type: "text-delta" as const, id: "t", delta })),
            { type: "text-end" as const, id: "t" },
            { type: "finish" as const, usage, finishReason: { unified: "stop" as const, raw: undefined } },
          ],
        }),
      };
    },
  });
  return { id: "fake", model: fake, price: { input: 1, cached: 1, output: 1 } };
}

const broken = 'root = Panel("A", [x])\nx = FancyBox("hi")';
const fixed = 'root = Panel("A", [x, y])\nx = Stat("A", 1)\ny = Button("More", @ToAssistant("Tell me more"))';
const checks = {
  tools: [],
  trackerFields: new Map(),
  hiddenWords: [],
  allowed: new Set(Object.keys(specs.module.components)),
  mayUse: async () => true,
  blocked: () => [],
} satisfies CheckWith;

const write = (model: ChosenModel, signal = new AbortController().signal) =>
  writeExperience({
    householdId: "h", jobId: "j", model, library: "module", system: "Be brief.", prompt: "Make it, and do not send these words: SECRET_REQUEST", checks, signal, note: () => {},
  });

describe("repairing a broken program", () => {
  beforeEach(() => vi.clearAllMocks());

  it("asks the AI again first, and doesn't repair when the second try is right", async () => {
    repair.mockResolvedValue({ status: "fixed", content: fixed });
    const model = modelOf([broken, fixed]);
    const program = await write(model);
    expect(program).toBe(fixed);
    // The model gets the reasons before Autofix is asked at all.
    expect(repair).not.toHaveBeenCalled();
    const most = mostItCanCost(model.price, "Be brief.Make it, and do not send these words: SECRET_REQUEST".length + limits().aiAnswerTokens * 2, limits().aiAnswerTokens);
    expect(reserve).toHaveBeenCalledWith(expect.objectContaining({ dollars: most * 2 + 0.25 }));
    expect(settled).toHaveBeenCalled();
  });

  it("sends only the second broken program, and uses the mended one", async () => {
    repair.mockResolvedValue({ status: "fixed", content: fixed });
    const notes: string[] = [];
    const model = modelOf([broken, broken]);
    const program = await writeExperience({
      householdId: "h", jobId: "j", model, library: "module", system: "Be brief.", prompt: "Make it", checks, signal: new AbortController().signal, note: (words) => notes.push(words),
    });
    expect(program).toBe(fixed);
    expect(repair).toHaveBeenCalledTimes(1);
    expect((repair.mock.calls[0] as unknown[])[1]).toContain("FancyBox");
    expect((repair.mock.calls[0] as unknown[])[1]).not.toContain("SECRET_REQUEST");
  });

  it("stops with the reasons when neither the second try nor the service could mend it", async () => {
    repair.mockResolvedValue({ status: "not_fixed", content: null });
    const notes: string[] = [];
    const model = modelOf([broken, broken]);
    await expect(
      writeExperience({
        householdId: "h", jobId: "j", model, library: "module", system: "Be brief.", prompt: "Make it", checks, signal: new AbortController().signal, note: (words) => notes.push(words),
      }),
    ).rejects.toThrow("We couldn't make that");
    expect(repair).toHaveBeenCalledTimes(1);
    expect(notes.join(" ")).toContain("couldn't mend");
  });

  it("carries on when the service fails", async () => {
    repair.mockRejectedValue(new Error("not reachable"));
    const notes: string[] = [];
    const model = modelOf([broken, broken]);
    await expect(
      writeExperience({
        householdId: "h", jobId: "j", model, library: "module", system: "Be brief.", prompt: "Make it", checks, signal: new AbortController().signal, note: (words) => notes.push(words),
      }),
    ).rejects.toThrow("We couldn't make that");
    expect(notes.join(" ")).toContain("Repair didn't work");
  });

  it("stops when the person stopped the request", async () => {
    const stop = new AbortController();
    stop.abort();
    repair.mockRejectedValue(new DOMException("stopped", "AbortError"));
    await expect(write(modelOf([broken]), stop.signal)).rejects.toThrow();
  });
});
