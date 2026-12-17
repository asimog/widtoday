import type { Role } from "./programs";
import { seeded } from "./seed";

/**
 * One thing to try asking for, on each home. It changes every day, fits what the person can use, and
 * sometimes starts from something the family really has. Adding a line here is enough.
 */
type Idea = { words: string; feature: string; roles?: Role[] };
const GROWN: Role[] = ["owner", "owner_delegate", "adult"];
const IDEAS: Idea[] = [
  { words: "A packing list for our next trip that everyone can add to", feature: "lists", roles: GROWN },
  { words: "What if our rent changes?", feature: "expenses", roles: ["owner", "owner_delegate"] },
  { words: "A vote on where we go this weekend, shared with everyone", feature: "family", roles: GROWN },
  { words: "Track when I water the plants", feature: "trackers", roles: [...GROWN, "grandparent"] },
  { words: "Saving for a holiday, with how far along we are", feature: "dreams", roles: GROWN },
  { words: "Everyone's birthdays, soonest first", feature: "events", roles: [...GROWN, "grandparent"] },
  { words: "Our family tree, with everyone in it", feature: "memories" },
  { words: "A timeline of our family's milestones", feature: "milestones", roles: [...GROWN, "grandparent"] },
  { words: "A bedtime story about a whale who is afraid of water", feature: "stories" },
  { words: "A mystery in our house, with Grandpa as the detective", feature: "stories", roles: ["child", ...GROWN] },
  { words: "An app with only dinosaurs", feature: "science", roles: ["child"] },
  { words: "Why do heavy ships float?", feature: "science" },
  { words: "How much would I weigh on Jupiter?", feature: "science", roles: ["child"] },
  { words: "A birthday card with a garden on it", feature: "studio" },
  { words: "A shelf of all my stories on my home", feature: "stories" },
  { words: "A page of our beach photos", feature: "memories", roles: [...GROWN, "grandparent"] },
  { words: "My old radio, as something I can turn around", feature: "memories", roles: ["grandparent"] },
];

export function ideaFor({ role, features, day, person, memories }: { role: Role; features: Set<string>; day: string; person: string; memories: string[] }): string | null {
  const own = features.has("stories") ? memories.slice(0, 5).map((name) => `Turn the memory “${name}” into a bedtime story`) : [];
  const ideas = [...IDEAS.filter((each) => features.has(each.feature) && (!each.roles || each.roles.includes(role))).map((each) => each.words), ...own];
  return ideas.length ? seeded(`${day} ${person}`).pick(ideas) : null;
}
