import { page } from "@/app/session";
import { awayThings } from "@/server/permissions/sharing";
import { titlesKept } from "@/server/search";
import { Away } from "./Away";

export default async function AwayPage() {
  const things = await page(async (session) => {
    const away = await awayThings(session, {});
    const titles = await titlesKept(session, { ids: away.map((each) => each.id) });
    return away.map(({ id, kind }) => ({ id, kind, title: titles[id] ?? "" }));
  });
  return <Away things={things} />;
}
