import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import type { LanguageModel, LanguageModelUsage } from "ai";
import { env, PUBLIC_MODEL_OWNER, type Effort } from "@/config/env";

export type Price = { input: number; cached: number; output: number };
export type ChosenModel = {
  id: string;
  model: LanguageModel;
  price: Price;
};

/** The jobs the AI does. Each can think a different amount: see MODEL_REASONING_* in .env.example. */
export type Job = "sort" | "screen" | "change" | "do" | "experience" | "story" | "planner";

/** How much the model thinks for one job. Undefined leaves it to the provider. */
export const reasoningFor = (job: Job): Effort | undefined => env().models?.reasoning[job];

export class ModelsOff extends Error {}

type Listed = { id: string; owned_by?: string };
let confirmed: Promise<void> | undefined;

/**
 * Checks once that every model in use is in the public catalogue, owned by the provider itself,
 * so a dedicated endpoint is never called. A failed check is tried again on the next call.
 */
export function confirmPublicModels(read: typeof fetch = fetch): Promise<void> {
  return (confirmed ??= (async () => {
    const { models } = env();
    if (!models) throw new ModelsOff("No model is set up.");
    const response = await read(`${models.baseUrl}/models`, { headers: { authorization: `Bearer ${models.apiKey}` } });
    if (!response.ok) throw new ModelsOff(`The public model list could not be read (${response.status}).`);
    const { data } = (await response.json()) as { data?: Listed[] };
    const shared = new Set((data ?? []).filter((model) => model.owned_by === PUBLIC_MODEL_OWNER).map((model) => model.id));
    const refused = [...new Set([models.strong.id, models.fast.id])].filter((id) => !shared.has(id));
    if (refused.length) throw new ModelsOff(`Only public models are used, and these aren't: ${refused.join(", ")}.`);
  })().catch((error: unknown) => {
    confirmed = undefined;
    throw error;
  }));
}

/** Every call to the model waits for the public check first. */
const publicOnly: typeof fetch = async (input, init) => {
  await confirmPublicModels();
  return fetch(input, init);
};

/** `strong` makes new things. `fast` makes small changes. */
export function chooseModel(kind: "strong" | "fast"): ChosenModel {
  const { models } = env();
  if (!models) throw new ModelsOff("No model is set up.");
  const { id, price } = models[kind];
  if (!price) throw new ModelsOff("The model has no price set, so spending can't be limited.");
  const provider = createOpenAICompatible({
    name: "models",
    baseURL: models.baseUrl,
    apiKey: models.apiKey,
    includeUsage: true,
    fetch: publicOnly,
  });
  return { id, price, model: provider.chatModel(id) };
}

const MILLION = 1_000_000;

export function costOf(price: Price, usage: Pick<LanguageModelUsage, "inputTokens" | "outputTokens" | "inputTokenDetails">) {
  const input = usage.inputTokens ?? 0;
  const cached = Math.min(usage.inputTokenDetails?.cacheReadTokens ?? 0, input);
  return ((input - cached) * price.input + cached * price.cached + (usage.outputTokens ?? 0) * price.output) / MILLION;
}

/** More than a call can cost: at least one token for every two characters, and the longest answer. */
export function mostItCanCost(price: Price, promptCharacters: number, answerTokens: number) {
  return ((promptCharacters / 2) * price.input + answerTokens * price.output) / MILLION;
}
