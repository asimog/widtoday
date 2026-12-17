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

/** What Explore offers each person. A card opens its own box; the rest put the words in a new chat. */
export type Offer = { name: string; about: string; feature: string; picture: { place: string; time: "day" | "morning" | "evening" | "night" } } & ({ card: "story" | "guided" | "discover" | "make" | "treasure" } | { words: string });
const at = (place: string, time: Offer["picture"]["time"] = "day") => ({ place, time });
const CARD = {
  story: { name: "Story", about: "Sit back and turn the pages", feature: "stories", card: "story", picture: at("forest", "morning") },
  guided: { name: "Story with choices", about: "You decide what happens next", feature: "stories", card: "guided", picture: at("castle") },
  discover: { name: "Discover", about: "Take things apart and see why", feature: "science", card: "discover", picture: at("space", "night") },
  make: { name: "Make something", about: "Scrapbooks, cards, drawings and tunes", feature: "studio", card: "make", picture: at("garden") },
  treasure: { name: "Treasured object", about: "Keep something precious, and turn it around", feature: "memories", card: "treasure", picture: at("living room", "evening") },
} satisfies Record<string, Offer>;
const ADULT: Offer[] = [
  { name: "Plan something", about: "A trip, a meal, a birthday", feature: "lists", words: "A plan for ", picture: at("train") },
  { name: "Keep track", about: "Anything, over time", feature: "trackers", words: "Track ", picture: at("farm") },
  { name: "Projects", about: "Steps, costs and notes", feature: "projects", words: "A project for ", picture: at("library") },
  { name: "Work and learning", about: "Where you're going, step by step", feature: "careers", words: "A career track for ", picture: at("street", "morning") },
  { name: "Hopes and savings", about: "What you'd love, and how far along you are", feature: "dreams", words: "Saving for ", picture: at("beach") },
  { name: "Family papers", about: "Where they are, and who knows", feature: "documents", words: "Where our important papers are and who knows", picture: at("living room") },
];
const OFFERS: Record<Role, Offer[]> = {
  child: [CARD.story, CARD.guided, CARD.discover, CARD.make, CARD.treasure],
  adult: [...ADULT, CARD.discover, CARD.make, CARD.story],
  owner: [
    { name: "What if?", about: "Try a change before you make it", feature: "expenses", words: "What if ", picture: at("street") },
    { name: "Who does what", about: "Every job at home, and who could step in", feature: "information", words: "Who does what at home, and who could step in", picture: at("kitchen", "morning") },
    ...ADULT, CARD.discover, CARD.make, CARD.story,
  ],
  owner_delegate: [],
  grandparent: [
    { name: "Tell a memory", about: "In your own voice", feature: "memories", words: "Help me record a memory", picture: at("garden", "evening") },
    { name: "Family photos", about: "Everyone, through the years", feature: "memories", words: "An album of our family photos", picture: at("beach") },
    { name: "Our family tree", about: "Who came before, and who came after", feature: "memories", words: "Our family tree", picture: at("park") },
    CARD.treasure,
    { name: "My day", about: "Medicines, visits and a gentle routine", feature: "medicines", words: "My medicines and visits for today", picture: at("bedroom", "morning") },
    CARD.story, CARD.discover,
  ],
};
OFFERS.owner_delegate = OFFERS.owner;
export const offersFor = ({ role, features }: { role: Role; features: Set<string> }) => OFFERS[role].filter((each) => features.has(each.feature));
