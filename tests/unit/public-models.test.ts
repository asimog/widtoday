import { afterEach, describe, expect, it, vi } from "vitest";

const catalogue = (models: { id: string; owned_by: string }[]) =>
  vi.fn(async () => new Response(JSON.stringify({ data: models }), { status: 200 })) as unknown as typeof fetch;

async function load(strong: string, fast = strong) {
  vi.resetModules();
  vi.stubEnv("MODEL_API_KEY", "k");
  vi.stubEnv("MODEL_STRONG", strong);
  vi.stubEnv("MODEL_FAST", fast);
  vi.stubEnv("MODEL_BASE_URL", "");
  return import("@/server/platform/models");
}

describe("public models only", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("accepts models the public catalogue owns", async () => {
    const { confirmPublicModels } = await load("org/Public-Model");
    await expect(confirmPublicModels(catalogue([{ id: "org/Public-Model", owned_by: "system" }]))).resolves.toBeUndefined();
  });

  it("refuses a model that is not in the public catalogue, such as a dedicated endpoint", async () => {
    const { confirmPublicModels, ModelsOff } = await load("org/Public-Model", "my-dedicated-endpoint");
    const check = confirmPublicModels(catalogue([{ id: "org/Public-Model", owned_by: "system" }, { id: "my-dedicated-endpoint", owned_by: "project-1" }]));
    await expect(check).rejects.toBeInstanceOf(ModelsOff);
    await expect(check).rejects.toThrow(/my-dedicated-endpoint/);
  });

  it("refuses when the catalogue can't be read, and checks again next time", async () => {
    const { confirmPublicModels } = await load("org/Public-Model");
    await expect(confirmPublicModels(vi.fn(async () => new Response("", { status: 401 })) as unknown as typeof fetch)).rejects.toThrow(/401/);
    await expect(confirmPublicModels(catalogue([{ id: "org/Public-Model", owned_by: "system" }]))).resolves.toBeUndefined();
  });
});
