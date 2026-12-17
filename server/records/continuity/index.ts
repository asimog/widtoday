import { householdPeople } from "@/server/people";
import { featuresFor, guarded } from "@/server/permissions/guard";
import { reachOf } from "@/server/permissions/sharing";
import { eventsIn } from "@/server/records/events";
import { keptOf } from "@/server/records/creations";
import type { CreationKind } from "@/shared/creations";

export type Known = { section: "responsibility" | "how_to" | "decision" | "fact" | "paper" | "contact" | "plan"; id: string; name: string; detail: string; person: string; gap: string };
type Row = { id: string; name: string } & Record<string, unknown>;

/**
 * What lets the home keep running, gathered from the records that already hold it: who does what and
 * who could step in, how things are done, what was decided, where papers are, who to call and what is
 * planned. Each person sees only what they may open, so a gap is never a hint about something hidden.
 */
export const householdKnows = guarded({ name: "see_household_knows", feature: "information", kind: "read" }, async (context): Promise<Known[]> => {
  const { db, person } = context;
  const on = new Set((await featuresFor(db, person)).filter((each) => each.answer !== "off").map((each) => each.id));
  const kept = async (kind: CreationKind, feature = "information") => (on.has(feature) ? ((await keptOf(context, kind)) as unknown as Row[]) : []);
  const here = await householdPeople(db, person.household.id);
  const names = new Map(here.map((each) => [each.id, each.name]));
  const who = (id: unknown) => names.get(String(id)) ?? "";
  const line = (...parts: unknown[]) => parts.filter(Boolean).join(". ");
  const [jobs, ways, decisions, facts, dependents, papers, contacts, projects] = await Promise.all([
    kept("responsibility"), kept("how_to"), kept("decision"), kept("household_fact"), kept("dependent", "dependents"), kept("document_record", "documents"), kept("contact"), kept("project", "projects"),
  ]);
  const alone = here.length < 2;
  const found: Known[] = [];
  const add = (section: Known["section"], row: Row, detail: string, by = "", gap = "") => found.push({ section, id: row.id, name: row.name, detail, person: by, gap: alone ? "" : gap });

  for (const each of jobs) {
    const [by, instead] = [who(each.done_by), who(each.stand_in)];
    add("responsibility", each, line(by && `${by} does this`, each.how_often, instead && `${instead} can step in`), by, by && !instead ? `Only ${by} does this, and nobody is down to step in` : "");
  }
  for (const each of dependents) {
    for (const [at, need] of ((each.needs as { what: string; how_often?: string; done_by?: string; stand_in?: string }[]) ?? []).entries()) {
      const [by, instead] = [who(need.done_by), who(need.stand_in)];
      add("responsibility", { id: `${each.id}:${at}`, name: `${need.what}, for ${each.name}` }, line(by && `${by} does this`, need.how_often, instead && `${instead} can step in`), by, by && !instead ? `Only ${by} does this, and nobody is down to step in` : "");
    }
  }
  for (const each of ways) add("how_to", each, line((each.steps as { name: string }[]).map((step, at) => `${at + 1}. ${step.name}`).join(" "), each.where));
  for (const each of decisions) add("decision", each, line(each.text !== each.name && each.text, each.why && `Because ${each.why}`, each.decided_on));
  for (const each of facts) add("fact", each, each.text === each.name ? "" : String(each.text ?? ""));
  for (const each of papers) {
    const knows = ((each.who_knows as string[]) ?? []).map(who).filter(Boolean);
    add("paper", each, line(each.kept_at, knows.length && `${knows.join(" and ")} ${knows.length > 1 ? "know" : "knows"}`), "", knows.length === 1 ? `Only ${knows[0]} knows where this is` : "");
  }
  for (const each of contacts) add("contact", each, line(each.what_for, each.phone));
  for (const each of projects) if (!each.finished) add("plan", each, line(each.aim));
  if (on.has("events")) for (const each of await eventsIn.inside(context, { period: "next_30_days" } as never)) add("plan", each as unknown as Row, String((each as { day?: string; date?: string }).day ?? (each as { date?: string }).date ?? ""));

  // Written down but shown to nobody else isn't known by the home yet.
  if (!alone) {
    for (const each of found) {
      if (each.gap || !["responsibility", "how_to", "paper"].includes(each.section) || each.id.includes(":")) continue;
      const { everyone, people } = await reachOf(context, each.id);
      if (!everyone && !people.length) each.gap = "Nobody else can open this yet";
    }
  }
  return found;
});
