import { decisionShape, type Decision, type Who } from "@/shared/planning";

/** What a record said when planning had six parts. */
type Earlier = {
  title?: string; words?: string | null; person?: string | null; outside?: string | null; agreed?: "yes" | "no" | "not_asked" | null; role?: "executor" | "guardian" | null; kept_at?: string | null;
};

const sentences = (...parts: (string | null | undefined)[]) => {
  const kept = [...new Set(parts.map((each) => each?.trim()).filter((each): each is string => Boolean(each)))];
  return kept.map((each) => (/[.!?…]$/.test(each) || kept.length === 1 ? each : `${each}.`)).join(" ");
};

/**
 * Reads a record from before as one of the three kinds of decision. Every word somebody wrote is
 * kept: what has no place of its own becomes a note, or a wish in their words.
 */
export function fromEarlier(row: { part: string; aboutThing: string | null; aboutPerson: string | null }, said: Earlier): Decision {
  const who: Who | null = said.person ? { person: said.person } : said.outside?.trim() ? { outside: said.outside.trim() } : null;
  const about = row.aboutThing ? { thing: row.aboutThing } : row.aboutPerson ? { person: row.aboutPerson } : undefined;
  const note = said.words?.trim() || undefined;
  if (row.part === "keepsake" && who && row.aboutThing) return decisionShape.parse({ kind: "passing", things: [row.aboutThing], to: [who], ...(note ? { note } : {}) });
  if (row.part === "role" && who && said.role) {
    return decisionShape.parse({ kind: "acting", role: said.role, who, ...(row.aboutPerson ? { for: { person: row.aboutPerson } } : {}), agreed: said.agreed ?? "not_asked", from: "died", ...(note ? { note } : {}) });
  }
  const words = sentences(said.title, said.words, said.kept_at && `It is kept at ${said.kept_at}`, said.outside && `For ${said.outside}`);
  return decisionShape.parse({ kind: "wish", words: (words || "Something to decide").slice(0, 8000), ...(about ? { about } : {}), ...(who ? { to: who } : {}) });
}
