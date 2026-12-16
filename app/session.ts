import { cookies, headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { openSession, personOf, type Session } from "@/server/people";
import { database } from "@/server/platform/database";
import { logFailure, safely } from "@/server/log";
import { AskFirst, NotFound, NotValid, OutOfDate, SignedOut } from "@/server/permissions/refusals";

export const SESSION_COOKIE = "widtoday";

/** Who is asking comes only from this cookie, never from what the browser or the AI sends. */
export const currentSession = cache(async (): Promise<Session | null> => {
  const secret = (await cookies()).get(SESSION_COOKIE)?.value;
  return secret ? safely("Checking a sign-in", async () => openSession(await database(), secret)) : null;
});

/** Scripts can't read the cookie, and it is only sent over https when the app is opened that way. */
export async function cookieOptions() {
  const from = await headers();
  const secure = (from.get("x-forwarded-proto") ?? from.get("origin") ?? "").startsWith("https");
  return { httpOnly: true, sameSite: "lax", secure, path: "/" } as const;
}

/** The kind of device, in words people recognise. */
export function deviceName(agent: string | null) {
  const given = agent ?? "";
  const device = /iPhone/.test(given)
    ? "iPhone"
    : /iPad/.test(given)
      ? "iPad"
      : /Android/.test(given)
        ? /Mobile/.test(given) ? "Android phone" : "Android tablet"
        : /Windows/.test(given)
          ? "Windows computer"
          : /Macintosh/.test(given)
            ? "Mac"
            : /Linux|CrOS/.test(given)
              ? "Computer"
              : "Device";
  const browser = /Edg/.test(given)
    ? "Edge"
    : /Firefox|FxiOS/.test(given)
      ? "Firefox"
      : /Chrome|CriOS/.test(given)
        ? "Chrome"
        : /Safari/.test(given)
          ? "Safari"
          : null;
  return browser ? `${device}, ${browser}` : device;
}

/** For pages: the person looking, or back to the front door. */
export async function signedInPerson() {
  const session = await currentSession();
  const person = session && (await personOf(await database(), session));
  if (!person) redirect("/");
  return { session, person };
}

/** Loads a page's records. A page someone may not see is the same as one that doesn't exist. */
export async function page<T>(load: (session: Session) => Promise<T>): Promise<T> {
  const { session } = await signedInPerson();
  return safely("Opening a page", () => load(session), (error) => error instanceof NotFound).catch((error) => {
    if (error instanceof NotFound) notFound();
    throw error;
  });
}

/** Runs a route for the signed-in person and turns refusals into answers that reveal nothing. */
export async function answer(run: (session: Session) => Promise<Response>): Promise<Response> {
  const reply = (status: number, error: string, more: object = {}) => Response.json({ error, ...more }, { status });
  try {
    const session = await currentSession();
    if (!session) throw new SignedOut();
    return await run(session);
  } catch (error) {
    if (error instanceof SignedOut) return reply(401, "signed_out");
    if (error instanceof NotFound) return reply(404, "not_found");
    if (error instanceof AskFirst) return reply(403, "ask_first");
    if (error instanceof OutOfDate) return reply(409, "out_of_date", { versions: error.current });
    if (error instanceof NotValid) return reply(400, "not_valid", { message: error.message });
    logFailure("A request", error);
    return reply(500, "failed");
  }
}

/** Reads a JSON body, or null if it isn't one. Other content types are refused. */
export async function jsonBody(request: Request): Promise<unknown> {
  if (!request.headers.get("content-type")?.startsWith("application/json")) return null;
  return request.json().catch(() => null);
}
