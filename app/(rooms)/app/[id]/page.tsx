import { notFound } from "next/navigation";
import { z } from "zod/v4";
import { familyToShareWith } from "@/app/family-list";
import { page, signedInPerson } from "@/app/session";
import { openApp } from "@/server/programs";
import { AppScreen } from "./AppScreen";

export default async function AppPage({ params }: PageProps<"/app/[id]">) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  await signedInPerson();
  const { app, people } = await page(async (session) => ({ app: await openApp(session, { id }), people: await familyToShareWith(session) }));
  return <AppScreen app={app} people={people} />;
}
