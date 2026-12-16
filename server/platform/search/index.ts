import { z } from "zod/v4";
import { env } from "@/config/env";

/** A lookup that didn't work, with the service's own status, so the person can be told why. */
export class LookupFailed extends Error {
  constructor(
    readonly service: string,
    readonly status: number | undefined,
    readonly headers: Record<string, string> = {},
  ) {
    super(`${service} failed${status ? ` with error ${status}` : ""}.`);
  }
}

export class LookupsOff extends Error {}

const pages = z.object({
  results: z.array(
    z.object({ title: z.string(), url: z.string(), text: z.string().nullish(), published_date: z.string().nullish() }),
  ),
});
const pictures = z.object({
  results: z.array(
    z.object({
      title: z.string(),
      image_url: z.string(),
      page_url: z.string(),
      source: z.string(),
      width: z.number().nullish(),
      height: z.number().nullish(),
      thumbnail_url: z.string().nullish(),
    }),
  ),
});

async function ask<T>(path: string, body: object, shape: z.ZodType<T>, signal?: AbortSignal): Promise<T> {
  const { search } = env();
  if (!search) throw new LookupsOff("Looking things up on the web isn't set up.");
  let response: Response;
  try {
    response = await fetch(`${search.baseUrl.replace(/\/+$/, "")}/${path}`, {
      method: "POST",
      headers: { authorization: `Bearer ${search.apiKey}`, "content-type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.any([AbortSignal.timeout(20_000), ...(signal ? [signal] : [])]),
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new LookupFailed("Web search", undefined);
  }
  if (!response.ok) throw new LookupFailed("Web search", response.status, Object.fromEntries(response.headers));
  return shape.parse(await response.json());
}

/** `sites` limits it to those addresses only. */
export async function searchPages(query: string, count: number, sites: string[] | null, signal?: AbortSignal) {
  const { results } = await ask("web", { query, num_results: count, ...(sites ? { include_domains: sites } : {}) }, pages, signal);
  return results;
}

export async function searchPictures(query: string, count: number, signal?: AbortSignal) {
  const { results } = await ask("images", { query, num_results: count }, pictures, signal);
  return results;
}
