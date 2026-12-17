import type { z } from "zod/v4";
import { LookupFailed } from "@/server/platform/search";

/** Reads from one trusted source. Null when it has nothing by that name. Nothing about the family is sent. */
export async function getFact<T>(service: string, address: string, shape: z.ZodType<T>): Promise<T | null> {
  let response: Response;
  try {
    response = await fetch(address, { signal: AbortSignal.timeout(15_000), headers: { accept: "application/json" } });
  } catch {
    throw new LookupFailed(service, undefined);
  }
  if (response.status === 404 || response.status === 400) return null;
  if (!response.ok) throw new LookupFailed(service, response.status, Object.fromEntries(response.headers));
  return shape.parse(await response.json());
}
