import { page } from "@/app/session";
import { seeFeatures } from "@/server/permissions/settings";
import { Features } from "./Features";

export default async function FeaturesPage() {
  return <Features features={await page((session) => seeFeatures(session, {}))} />;
}
