import { notFound } from "next/navigation";
import { z } from "zod/v4";
import { page } from "@/app/session";
import { NotFound, NotValid } from "@/server/permissions/refusals";
import { storyToPrint } from "@/server/records/stories";
import { PrintScreen } from "./PrintScreen";

/** Every page of a story laid out for paper. An adventure prints the way this reader went. */
export default async function PrintPage({ params }: PageProps<"/story/[id]/print">) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const story = await page((session) =>
    storyToPrint(session, { id }).catch((error) => {
      // A story kept from a child can't be printed either.
      throw error instanceof NotValid ? new NotFound() : error;
    }),
  );
  return <PrintScreen story={story} />;
}
