import { notFound } from "next/navigation";
import { z } from "zod/v4";
import { familyToShareWith } from "@/app/family-list";
import { currentSession, page, signedInPerson } from "@/app/session";
import { NotValid } from "@/server/permissions/refusals";
import { openStory } from "@/server/records/stories";
import { StoryScreen } from "./StoryScreen";
import styles from "@/app/shell/shell.module.css";

export default async function StoryPage({ params, searchParams }: PageProps<"/story/[id]">) {
  const { id } = await params;
  const together = (await searchParams).together !== undefined;
  if (!z.uuid().safeParse(id).success) notFound();
  const { session } = await signedInPerson();
  // A story kept from a child says so kindly, instead of failing.
  const kept = await openStory(session, { id, together }).then(() => null, (error) => (error instanceof NotValid ? error.message : null));
  if (kept) return <main className={styles.home}><p className={styles.empty}>{kept}</p></main>;
  const { story, people } = await page(async () => ({ story: await openStory((await currentSession())!, { id, together }), people: await familyToShareWith(session) }));
  return <StoryScreen key={`${id}:${together}:${story.version}`} first={story} together={together} people={people} />;
}
