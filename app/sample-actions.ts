"use server";

import { cookies, headers } from "next/headers";
import { z } from "zod/v4";
import { type Done } from "@/app/actions";
import { cookieOptions, currentSession, deviceName, SESSION_COOKIE } from "@/app/session";
import { kindOf, logFailure } from "@/server/log";
import { NotFound, NotValid, SignedOut } from "@/server/permissions/refusals";
import { enterSample, leaveCopy, switchFace } from "@/server/sample";

/*
 * Only for an install that shows the made-up family. In a real family's home each of these answers as
 * if it didn't exist.
 */

async function attempt(run: () => Promise<void>): Promise<Done> {
  try {
    await run();
    return { ok: true };
  } catch (error) {
    if (error instanceof NotValid) return { ok: false, message: error.message };
    if (error instanceof NotFound || error instanceof SignedOut) return { ok: false, message: "That couldn't be found, or it can't be done." };
    logFailure("Opening the sample family", error);
    return { ok: false, message: `That didn't work (${kindOf(error)}). Try again?` };
  }
}

async function comeIn(as?: string) {
  const { secret, expiresAt } = await enterSample(deviceName((await headers()).get("user-agent")), as);
  (await cookies()).set(SESSION_COOKIE, secret, { ...(await cookieOptions()), expires: expiresAt });
}

/** A new visitor gets a copy of the family to themselves. Someone who already has one keeps it. */
export async function visitSample(): Promise<Done> {
  return attempt(async () => {
    if (!(await currentSession())) await comeIn();
  });
}

export async function lookAs(person: string): Promise<Done> {
  return attempt(async () => {
    const to = z.uuid().safeParse(person);
    const session = await currentSession();
    if (!to.success || !session) throw new NotFound();
    await switchFace(session, { person: to.data });
  });
}

/** Puts every record back as it was at the start, as the person they were looking as. */
export async function startAgain(): Promise<Done> {
  return attempt(async () => {
    const session = await currentSession();
    if (!session) throw new NotFound();
    const { name, remove } = await leaveCopy(session, {});
    await comeIn(name);
    // They already have the new one, so a failure here isn't theirs to deal with. The tidy tries again.
    await remove().catch((error) => logFailure("Removing a copy of the sample family", error));
  });
}
