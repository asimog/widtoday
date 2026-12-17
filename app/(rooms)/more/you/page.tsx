import { page } from "@/app/session";
import { remembered } from "@/server/records/memory";
import { myChoices } from "@/server/safety";
import { You } from "./You";

export default async function YouPage() {
  const given = await page(async (session) => ({ kept: await remembered(session, {}), choices: await myChoices(session, {}) }));
  return <You {...given} />;
}
