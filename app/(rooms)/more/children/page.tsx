import { page } from "@/app/session";
import { childDevices } from "@/server/people/manage";
import { openReports, seeSafety } from "@/server/safety";
import { Children } from "./Children";

export default async function ChildrenPage() {
  const given = await page(async (session) => ({ safety: await seeSafety(session, {}), reports: await openReports(session, {}), devices: await childDevices(session, {}) }));
  return <Children {...given} />;
}
