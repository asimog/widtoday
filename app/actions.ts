"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { refresh } from "next/cache";
import { z } from "zod/v4";
import { cookieOptions, currentSession, deviceName, SESSION_COOKIE } from "@/app/session";
import { database } from "@/server/platform/database";
import type { Session } from "@/server/people";
import { join } from "@/server/people/join";
import { setMyLogin, setUpHome, signInWithPassword } from "@/server/people/passwords";
import { setMyName, setMyPhoto } from "@/server/people/profile";
import { addPerson, changeRole, knowNewDevices, makeLink, myDevices, setStanding, signOutDevice } from "@/server/people/manage";
import { decide, seenAnswer } from "@/server/permissions/approvals";
import { kindOf, logFailure } from "@/server/log";
import { NotFound, NotValid, SignedOut } from "@/server/permissions/refusals";
import { setFeature } from "@/server/permissions/settings";

/*
 * Anyone can call these with anything, so each one checks what it was sent, and the guarded function
 * behind it checks who is asking.
 */

export type Done<T = object> = ({ ok: true } & T) | { ok: false; message: string };

async function act<Input, T extends object>(
  shape: z.ZodType<Input>,
  given: unknown,
  run: (session: Session, input: Input) => Promise<T>,
): Promise<Done<T>> {
  try {
    const input = shape.safeParse(given);
    if (!input.success) return { ok: false, message: "That couldn't be used. Check it and try again." };
    const session = await currentSession();
    if (!session) throw new SignedOut();
    const result = await run(session, input.data);
    refresh();
    return { ok: true, ...result };
  } catch (error) {
    if (error instanceof NotValid) return { ok: false, message: error.message };
    if (error instanceof SignedOut) return { ok: false, message: "You're signed out on this device. Open your link again." };
    if (error instanceof NotFound) return { ok: false, message: "That couldn't be found, or it can't be done." };
    logFailure("An action", error);
    return { ok: false, message: `That didn't work (${kindOf(error)}). Try again?` };
  }
}

const id = z.uuid();
const link = ({ code }: { code: string }) => ({ path: `/join/${code}` });

/** Uses a link. This is the one action that works without being signed in. */
export async function joinWith(code: string): Promise<Done> {
  const store = await cookies();
  const agent = (await headers()).get("user-agent");
  const signedIn =
    typeof code === "string"
      ? await join(await database(), code, deviceName(agent), store.get(SESSION_COOKIE)?.value)
      : null;
  if (!signedIn) return { ok: false, message: "This link has already been used, or it has run out. Ask for a new one." };
  store.set(SESSION_COOKIE, signedIn.secret, { ...(await cookieOptions()), expires: signedIn.expiresAt });
  redirect("/");
}

/** The front door of a new install: the first person sets up the home and becomes its Owner. */
export async function setUpWith(given: { name: string; username: string; password: string; currency: string; timeZone: string; key?: string }): Promise<Done> {
  const shape = z.object({ name: z.string().max(60), username: z.string().max(40), password: z.string().max(200), currency: z.string().length(3), timeZone: z.string().max(60), key: z.string().max(200).optional() });
  const input = shape.safeParse(given);
  if (!input.success) return { ok: false, message: "That couldn't be used. Check it and try again." };
  const store = await cookies();
  try {
    const signedIn = await setUpHome(await database(), input.data, deviceName((await headers()).get("user-agent")));
    store.set(SESSION_COOKIE, signedIn.secret, { ...(await cookieOptions()), expires: signedIn.expiresAt });
  } catch (error) {
    if (error instanceof NotValid) return { ok: false, message: error.message };
    logFailure("Setting up a home", error);
    return { ok: false, message: "Something went wrong. Nothing was set up. Try again." };
  }
  redirect("/");
}

/** Signs in with a username and password, from the front door. */
export async function signInWith(given: { username: string; password: string }): Promise<Done> {
  const input = z.object({ username: z.string().max(40), password: z.string().max(200) }).safeParse(given);
  if (!input.success) return { ok: false, message: "That username and password don't match." };
  const store = await cookies();
  try {
    const signedIn = await signInWithPassword(await database(), input.data, deviceName((await headers()).get("user-agent")));
    store.set(SESSION_COOKIE, signedIn.secret, { ...(await cookieOptions()), expires: signedIn.expiresAt });
  } catch (error) {
    if (error instanceof NotValid) return { ok: false, message: error.message };
    logFailure("Signing in", error);
    return { ok: false, message: "Something went wrong. Try again." };
  }
  redirect("/");
}

/** Someone chooses their own username and password. */
export async function setLoginWith(given: { username: string; password: string }) {
  const shape = z.object({ username: z.string().max(40), password: z.string().max(200) });
  return act(shape, given, (session, input) => setMyLogin(session, input));
}

/** Someone changes the name everyone at home sees. */
export async function setNameWith(name: string) {
  return act(z.object({ name: z.string().max(60) }), { name }, (session, input) => setMyName(session, input));
}

/** Someone chooses a photo they uploaded as their picture, or none for their drawn face. */
export async function setPhotoWith(photo: string | null) {
  return act(z.object({ photo: id.nullable() }), { photo }, (session, input) => setMyPhoto(session, input));
}

export async function addSomeone(given: { name: string; role: string }) {
  const shape = z.object({
    name: z.string().trim().min(1).max(60),
    role: z.enum(["owner_delegate", "adult", "child", "grandparent"]),
  });
  return act(shape, given, async (session, input) => link(await addPerson(session, input)));
}

export async function linkFor(person: string) {
  return act(id, person, async (session, input) => link(await makeLink(session, { person: input })));
}

export async function changeStanding(person: string, standing: string) {
  const shape = z.object({ person: id, standing: z.enum(["here", "paused", "removed"]) });
  return act(shape, { person, standing }, (session, input) => setStanding(session, input));
}

export async function changeRoleOf(person: string, role: string) {
  const shape = z.object({ person: id, role: z.enum(["owner_delegate", "adult", "child", "grandparent"]) });
  return act(shape, { person, role }, (session, input) => changeRole(session, input));
}

export async function signOut(device: string): Promise<Done> {
  const done = await act(id, device, async (session, input) => {
    const mine = (await myDevices(session, {})).find((each) => each.id === input);
    await signOutDevice(session, { id: input });
    return { thisOne: mine?.thisOne ?? false };
  });
  if (done.ok && done.thisOne) {
    (await cookies()).delete(SESSION_COOKIE);
    redirect("/");
  }
  return done;
}

export async function knowDevices() {
  return act(z.undefined(), undefined, (session) => knowNewDevices(session, {}));
}

export async function chooseFeature(feature: string, person: string | null, answer: string | null) {
  const shape = z.object({
    feature: z.string().max(60),
    person: id.nullable(),
    answer: z.enum(["on", "ask", "off"]).nullable(),
  });
  return act(shape, { feature, person, answer }, (session, input) => setFeature(session, input));
}

export async function answerAsk(ask: string, decision: string, note: string) {
  const shape = z.object({ id, decision: z.enum(["once", "always", "no"]), note: z.string().max(300) });
  return act(shape, { id: ask, decision, note }, (session, input) => decide(session, input));
}

export async function gotAnswer(ask: string) {
  return act(id, ask, (session, input) => seenAnswer(session, { id: input }));
}
