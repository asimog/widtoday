import { createHash, timingSafeEqual } from "node:crypto";
import { env } from "@/config/env";
import { dailyTidy } from "@/server/daily";

export const maxDuration = 300;

const same = (a: string, b: string) => {
  const digest = (text: string) => createHash("sha256").update(text).digest();
  return timingSafeEqual(digest(a), digest(b));
};

/** Run once a day by the host's schedule, with DAILY_KEY. To anyone else it doesn't exist. */
export async function GET(request: Request) {
  const { dailyKey } = env();
  const given = request.headers.get("authorization")?.replace(/^Bearer /, "") ?? "";
  if (!dailyKey || !same(given, dailyKey)) return Response.json({ error: "not_found" }, { status: 404 });
  const result = await dailyTidy();
  return Response.json(result, { status: result.failed.length ? 500 : 200 });
}
