import { z } from "zod/v4";
import { notFound } from "next/navigation";
import { page, signedInPerson } from "@/app/session";
import { openModule } from "@/server/programs";
import { myPlace } from "@/server/programs/progress";
import { familyToShareWith } from "@/app/family-list";
import { ModuleScreen } from "./ModuleScreen";

export default async function OpenPage({ params }: PageProps<"/open/[id]">) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  await signedInPerson();
  const { module, place, people } = await page(async (session) => ({ module: await openModule(session, { id }), place: await myPlace(session, { id }), people: await familyToShareWith(session) }));
  return <ModuleScreen module={module} place={place} people={people} />;
}
