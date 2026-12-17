import { notFound, redirect } from "next/navigation";
import { z } from "zod/v4";
import { page, signedInPerson } from "@/app/session";
import { threadAbout } from "@/server/family";

/** A story is read in its own chat. `?together` follows the one everyone it is shared with reads. */
export default async function Open({ params, searchParams }: PageProps<"/story/[id]">) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  await signedInPerson();
  const { id: thread } = await page((session) => threadAbout(session, { id }));
  redirect(`/chat/${thread}${(await searchParams).together !== undefined ? "?together" : ""}`);
}
