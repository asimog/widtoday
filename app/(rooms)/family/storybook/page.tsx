import { readyPage } from "@/app/ready-view";
import { page } from "@/app/session";
import { ReadyScreen } from "@/app/shell/ReadyScreen";

export default async function FamilyReadyPage() {
  return <ReadyScreen {...(await page((session) => readyPage(session, "storybook")))} path="/family/storybook" />;
}
