import type { Role } from "./programs";
import { seeded } from "./seed";

/**
 * Things to try asking for, on each home. They change every day, fit what the person can use, and
 * sometimes start from something the family really has. Adding a line here is enough.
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
  { words: "A mystery in our house, with Grandad as the detective", feature: "stories", roles: ["child", ...GROWN] },
  { words: "An app with only dinosaurs", feature: "science", roles: ["child"] },
  { words: "Why do heavy ships float?", feature: "science" },
  { words: "How much would I weigh on Jupiter?", feature: "science", roles: ["child"] },
  { words: "A birthday card with a garden on it", feature: "studio" },
  { words: "A shelf of all my stories on my home", feature: "stories" },
  { words: "A page of our beach photos", feature: "memories", roles: [...GROWN, "grandparent"] },
  { words: "My old radio, as something I can turn around", feature: "memories", roles: ["grandparent"] },
  // What Explore used to offer as tiles. Here they are one press away from the box to ask in.
  { words: "Who does what at home, and who could step in", feature: "information", roles: ["owner", "owner_delegate"] },
  { words: "A plan for Sunday lunch, with what to buy and who brings what", feature: "lists", roles: GROWN },
  { words: "Track how much water I drink each day", feature: "trackers" },
  { words: "A project for painting the children's room, with steps and costs", feature: "projects", roles: GROWN },
  { words: "A career track for learning to cook, step by step", feature: "careers", roles: GROWN },
  { words: "Where our important papers are, and who knows", feature: "documents", roles: GROWN },
  { words: "Help me record a memory", feature: "memories", roles: ["grandparent"] },
  { words: "An album of our family photos", feature: "memories", roles: ["grandparent"] },
  { words: "My medicines and visits for today", feature: "medicines", roles: ["grandparent"] },
];

/** Up to `count` different ideas for today. The same person sees the same ones all day. */
export function ideasFor({ role, features, day, person, memories, count = 3 }: { role: Role; features: Set<string>; day: string; person: string; memories: string[]; count?: number }): string[] {
  const own = features.has("stories") ? memories.slice(0, 5).map((name) => `Turn the memory “${name}” into a bedtime story`) : [];
  const left = [...IDEAS.filter((each) => features.has(each.feature) && (!each.roles || each.roles.includes(role))).map((each) => each.words), ...own];
  const random = seeded(`${day} ${person}`);
  const chosen: string[] = [];
  while (chosen.length < count && left.length) chosen.push(left.splice(left.indexOf(random.pick(left)), 1)[0]!);
  return chosen;
}

/** A few ways to begin an empty chat, for this person. Only what is turned on for them is offered. */
const STARTS: Idea[] = [
  { words: "Show our money for this month", feature: "expenses", roles: ["owner", "owner_delegate"] },
  { words: "What if our rent changes?", feature: "expenses", roles: ["owner", "owner_delegate"] },
  { words: "Who does what at home, and who could step in", feature: "information", roles: GROWN },
  { words: "Plan Sunday lunch and let everyone vote", feature: "family", roles: GROWN },
  { words: "A grocery list we can all add to", feature: "lists", roles: GROWN },
  { words: "What do I need to do this week?", feature: "tasks", roles: GROWN },
  { words: "An adventure where I choose what happens", feature: "stories", roles: ["child"] },
  { words: "How does a car engine work?", feature: "science" },
  { words: "How far away is the Andromeda galaxy?", feature: "science", roles: ["child"] },
  { words: "A happy little tune", feature: "studio", roles: ["child"] },
  { words: "Help me record a memory", feature: "memories", roles: ["grandparent"] },
  { words: "Show my medicines for today", feature: "medicines", roles: ["grandparent"] },
  { words: "Our family tree", feature: "memories", roles: ["grandparent"] },
];
export const startersFor = ({ role, features }: { role: Role; features: Set<string> }) =>
  STARTS.filter((each) => features.has(each.feature) && (!each.roles || each.roles.includes(role))).slice(0, 4).map((each) => each.words);

/**
 * What Explore offers: the experiences that have their own kind of screen. Each opens its own box,
 * and the AI writes it with that experience's own components. Everything else is asked for on Home.
 */
export type Offer = { name: string; about: string; feature: string; card: "story" | "guided" | "discover" | "learn" | "make" | "memory"; emoji: string[]; colour: string };
const OFFERS: Offer[] = [
  { name: "Story", about: "Sit back and turn the pages", feature: "stories", card: "story", emoji: ["📖", "🌙", "🦉"], colour: "#6d4df2" },
  { name: "Story with choices", about: "You decide what happens next", feature: "stories", card: "guided", emoji: ["🗺️", "🧭", "🐉"], colour: "#c2410c" },
  { name: "Discover", about: "Try it, and see why", feature: "science", card: "discover", emoji: ["🔭", "🪐", "⚙️"], colour: "#0b7285" },
  { name: "Learn", about: "A tutor who asks, so you work it out", feature: "learning", card: "learn", emoji: ["🎓", "💡", "🧩"], colour: "#4f46e5" },
  { name: "Make something", about: "Scrapbooks, cards and drawings", feature: "studio", card: "make", emoji: ["🎨", "💌", "✂️"], colour: "#be185d" },
  { name: "Treasured memory", about: "Keep a precious memory, in your own words", feature: "memories", card: "memory", emoji: ["💭", "📷", "💛"], colour: "#a16207" },
];
/** How each experience looks wherever it is offered: Explore, and the StartCard in a screen. */
export const lookOf = (card: Offer["card"]) => OFFERS.find((each) => each.card === card)!;
export const offersFor = ({ features }: { role: Role; features: Set<string> }) => OFFERS.filter((each) => features.has(each.feature));
