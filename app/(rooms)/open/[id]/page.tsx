import { notFound, redirect } from "next/navigation";
import { z } from "zod/v4";
import { page, signedInPerson } from "@/app/session";
import { threadAbout } from "@/server/family";

/** A screen opens inside its own chat, with the live thing in it. */
export default async function Open({ params }: PageProps<"/open/[id]">) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  await signedInPerson();
  const { id: thread } = await page((session) => threadAbout(session, { id }));
  redirect(`/chat/${thread}`);
}
