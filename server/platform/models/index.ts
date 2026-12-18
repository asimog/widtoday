import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import type { LanguageModel, LanguageModelUsage } from "ai";
import { env } from "@/config/env";

export type Price = { input: number; cached: number; output: number };
export type ChosenModel = {
  id: string;
  model: LanguageModel;
  price: Price;
  reasoning?: "none" | "minimal" | "low" | "medium" | "high";
  /** For a quick sort. Some models refuse "none", so it is a setting. */
  quickReasoning?: "none" | "minimal" | "low" | "medium" | "high";
};

export class ModelsOff extends Error {}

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
  });
  return { id, price, model: provider.chatModel(id), reasoning: models.reasoning, quickReasoning: models.quickReasoning };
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
