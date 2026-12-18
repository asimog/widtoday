import { beforeEach, describe, expect, it, vi } from "vitest";
import { MockLanguageModelV4, simulateReadableStream } from "ai/test";
import type { Session } from "@/server/people";
import type { ChosenModel } from "@/server/platform/models";

const { repair, reserve, settled, startPrivateJob, logFailure, modelRef } = vi.hoisted(() => ({
  repair: vi.fn(),
  reserve: vi.fn(),
  settled: vi.fn(),
  startPrivateJob: vi.fn(async (...args: unknown[]) => void args),
  logFailure: vi.fn(),
  modelRef: { current: null as ChosenModel | null },
}));

vi.mock("@/server/platform/repair", () => ({ repairPrice: () => 0.5, repairProgram: (...args: unknown[]) => repair(...args) }));
vi.mock("@/server/jobs", () => ({
  reserve: (given: unknown) => {
    reserve(given);
    return { settle: async (cost: unknown) => settled(cost) };
  },
  startPrivateJob: (session: unknown, given: unknown) => startPrivateJob(session, given),
}));
vi.mock("@/server/people", () => ({ personOf: async () => ({ household: { id: "h" } }) }));
vi.mock("@/server/platform/database", () => ({ database: async () => ({}) }));
vi.mock("@/server/log", () => ({ logFailure: (...args: unknown[]) => logFailure(...args) }));
vi.mock("@/server/records/planning", () => ({
  seePlan: async () => ({ me: "me", currency: "USD", nodes: [], lines: [], decisions: [], checks: [], reviewers: [], sentence: "", alsoPrivate: [] }),
}));
vi.mock("@/server/platform/models", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/server/platform/models")>();
  return { ...actual, chooseModel: () => modelRef.current! };
});

const usage = { inputTokens: { total: 10, noCache: 10, cacheRead: 0, cacheWrite: 0 }, outputTokens: { total: 5, text: 5, reasoning: 0 } };
function modelOf(text: string): ChosenModel {
  const fake = new MockLanguageModelV4({
    doStream: async () => ({
      stream: simulateReadableStream({
        chunks: [
          { type: "stream-start" as const, warnings: [] },
          { type: "text-start" as const, id: "t" },
          ...(text.match(/[\s\S]{1,40}/g) ?? []).map((delta) => ({ type: "text-delta" as const, id: "t", delta })),
          { type: "text-end" as const, id: "t" },
          { type: "finish" as const, usage, finishReason: { unified: "stop" as const, raw: undefined } },
        ],
      }),
    }),
  });
  return { id: "fake", model: fake, price: { input: 1, cached: 1, output: 1 }, reasoning: "none" };
}

const broken = "root = PlanHome([NoSuch()])";
const fixed = "root = PlanHome([CareMap()])";

async function read(words = "SECRET plan words") {
  const { understandPlan } = await import("@/agent/plan");
  const stream = await understandPlan({} as Session, { words, about: "SECRET thing" }, new AbortController().signal);
  return new Response(stream).text();
}

describe("repairing the planner", () => {
  beforeEach(() => vi.clearAllMocks());

  it("sends the mended program after the marker, and only the program to the service", async () => {
    modelRef.current = modelOf(broken);
    repair.mockResolvedValue({ status: "fixed", content: fixed });
    const body = await read();
    expect(body).toContain("widtoday-mended");
    expect(body).toContain(fixed);
    expect(repair).toHaveBeenCalledTimes(1);
    expect((repair.mock.calls[0] as unknown[])[1]).toContain("PlanHome");
    expect(JSON.stringify(repair.mock.calls)).not.toContain("SECRET");
    expect(JSON.stringify(startPrivateJob.mock.calls)).not.toContain("SECRET");
    expect(JSON.stringify(reserve.mock.calls)).not.toContain("SECRET");
    expect(JSON.stringify(settled.mock.calls)).not.toContain("SECRET");
  });

  it("keeps what arrived when the service fails", async () => {
    modelRef.current = modelOf(broken);
    repair.mockRejectedValue(new Error("not reachable"));
    const body = await read();
    expect(body).toContain(broken);
    expect(body).not.toContain("widtoday-mended");
  });

  it("keeps what arrived when repair isn't set up", async () => {
    modelRef.current = modelOf(broken);
    repair.mockResolvedValue(null);
    const body = await read();
    expect(body).toContain(broken);
    expect(body).not.toContain("widtoday-mended");
  });

  it("doesn't ask the service for a program that is already whole", async () => {
    modelRef.current = modelOf(fixed);
    repair.mockResolvedValue(null);
    const body = await read();
    expect(body).toContain(fixed);
    expect(repair).not.toHaveBeenCalled();
  });
});
