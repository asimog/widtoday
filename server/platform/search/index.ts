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

type Page = z.infer<typeof pages>["results"][number];

/** `sites` limits it to those addresses only. A server that can't limit sites never searches for them. */
export async function searchPages(query: string, count: number, sites: string[] | null, signal?: AbortSignal): Promise<Page[]> {
  const { searchServer } = env();
  if (searchServer) return searchByServer(searchServer, query, count, sites, signal);
  const { results } = await ask("web", { query, num_results: count, ...(sites ? { include_domains: sites } : {}) }, pages, signal);
  return results;
}

type Server = NonNullable<ReturnType<typeof env>["searchServer"]>;

/** Hostname without leading `www.`, or null if the URL isn't valid. */
export function hostOf(url: string): string | null {
  try {
    return new URL(url).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return null;
  }
}

/** True when a URL belongs to one of the approved domains (exact host or subdomain, never a suffix match). */
export function allowedSite(url: string, sites: string[]): boolean {
  const host = hostOf(url);
  if (!host) return false;
  return sites.some((raw) => {
    const site = raw.trim().toLowerCase().replace(/^www\./, "");
    return Boolean(site) && (host === site || host.endsWith(`.${site}`));
  });
}

/** What a search tool on an MCP server answered, read as pages: structured results, or JSON in its text. */
export function pagesFrom(answer: { content?: { type: string; text?: string }[]; structuredContent?: unknown; isError?: boolean }): Page[] {
  const loose = z.array(z.object({ title: z.string().nullish(), name: z.string().nullish(), url: z.string(), text: z.string().nullish(), description: z.string().nullish(), content: z.string().nullish(), snippet: z.string().nullish(), published_date: z.string().nullish(), published: z.string().nullish() }));
  const listIn = (value: unknown): unknown => (Array.isArray(value) ? value : value && typeof value === "object" ? ((value as { results?: unknown; web?: { results?: unknown } }).results ?? (value as { web?: { results?: unknown } }).web?.results) : undefined);
  const tries: unknown[] = [listIn(answer.structuredContent)];
  for (const each of answer.content ?? []) {
    if (each.type !== "text" || !each.text) continue;
    try {
      tries.push(listIn(JSON.parse(each.text)));
    } catch {
      // Words, not JSON. Nothing to read as pages.
    }
  }
  for (const found of tries) {
    const read = loose.safeParse(found);
    if (read.success) {
      return read.data.map((each) => ({ title: each.title ?? each.name ?? new URL(each.url).hostname, url: each.url, text: each.text ?? each.content ?? each.description ?? each.snippet ?? null, published_date: each.published_date ?? each.published ?? null }));
    }
  }
  return [];
}

async function searchByServer(server: Server, query: string, count: number, sites: string[] | null, signal?: AbortSignal): Promise<Page[]> {
  if (sites && !server.sites) throw new LookupsOff("This web search can't keep to the approved sites, so it isn't used for children.");
  const { createMCPClient } = await import("@ai-sdk/mcp");
  let client: Awaited<ReturnType<typeof createMCPClient>> | undefined;
  try {
    client = await createMCPClient({
      transport: { type: "http", url: server.url, redirect: "error", ...(server.key ? { headers: { authorization: `Bearer ${server.key}` } } : {}) },
    });
    const answer = (await client.callTool({
      name: server.tool,
      arguments: { [server.query]: query, ...(server.count ? { [server.count]: count } : {}), ...(sites && server.sites ? { [server.sites]: sites } : {}) },
      options: { signal: AbortSignal.any([AbortSignal.timeout(20_000), ...(signal ? [signal] : [])]) },
    })) as Parameters<typeof pagesFrom>[0];
    if (answer.isError) throw new LookupFailed("Web search", undefined);
    const found = pagesFrom(answer).slice(0, count);
    // Kept to the approved sites even if the server ignored the limit.
    return sites ? found.filter((each) => allowedSite(each.url, sites)) : found;
  } catch (error) {
    if (signal?.aborted || error instanceof LookupsOff || error instanceof LookupFailed) throw error;
    throw new LookupFailed("Web search", undefined);
  } finally {
    await client?.close().catch(() => {});
  }
}

export async function searchPictures(query: string, count: number, signal?: AbortSignal) {
  const { results } = await ask("images", { query, num_results: count }, pictures, signal);
  return results;
}
