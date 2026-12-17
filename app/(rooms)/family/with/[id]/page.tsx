import { readyPage } from "@/app/ready-view";
import { page } from "@/app/session";
import { ReadyScreen } from "@/app/shell/ReadyScreen";

/** Everything this person and one other share. Each of the two has their own way of arranging it. */
export default async function WithPage({ params }: PageProps<"/family/with/[id]">) {
  const { id } = await params;
  return <ReadyScreen key={id} {...(await page((session) => readyPage(session, `with:${id}`)))} path={`/family/with/${id}`} />;
}
