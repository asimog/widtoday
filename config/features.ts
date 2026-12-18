import type { Capability } from "@/components/registry";
import type { Role } from "@/server/people";

/**
 * Features are data. Adding one here gives it its settings, its place in search and its tools. It
 * must not need changes to navigation or the agent. `onlyFor` hides a feature completely from every
 * other role: they get the same answer as for something that doesn't exist.
 */
export type Feature = {
  id: string;
  name: string;
  /**
   * `core` runs WidToday itself, so it is always on and isn't listed. Children start with every
   * `experience` and everything `together`, and nothing that is `everyday` or `care`, until the Owner or OwnerDelegate chooses.
   */
  group: "core" | "experience" | "together" | "everyday" | "care" | "private";
  onlyFor?: readonly Role[];
  /** Words that must never reach anyone outside `onlyFor`. */
  privateWords?: string[];
  /** When the AI should use it, in a few words. */
  about?: string;
  /**
   * A feature is a domain. These are the general behaviours its screens need, beyond the core every
   * screen has. The AI is offered their components only when a request uses this domain.
   */
  capabilities?: Capability[];
  /** What the AI should know when it writes for this domain, one line each. */
  notes?: string[];
  /** Rules that hold for this domain's records wherever they are shown. The tools and the checker enforce them. */
  safety?: string[];
};

export const features: Feature[] = [
  { id: "household", name: "Running the household", group: "core" },

  { id: "modules", name: "Make your own modules", group: "experience", about: "any module or app", capabilities: ["records", "charts", "time"] },
  { id: "stories", name: "Stories", group: "experience", about: "told and playable stories", capabilities: ["starting"] },
  { id: "characters", name: "Characters and worlds", group: "experience", about: "characters, worlds and places to reuse in stories and pictures" },
  { id: "science", name: "Science and discovery", group: "experience", about: "molecules, planets and how things work, with trusted facts" },
  { id: "studio", name: "Art and inventions", group: "experience", about: "drawings, pictures, sounds and inventions" },
  { id: "memories", name: "Memories and albums", group: "experience", about: "memories, recordings, photos, albums, treasured objects, the family tree and the family's history", capabilities: ["media", "history", "people"], notes: ["Someone's own words are shown as they said them, with Quote. Never rewrite them."], safety: ["Never say who a treasured thing goes to outside the private planner."] },
  { id: "collections", name: "Collections and quests", group: "experience", about: "things someone has made, found or finished", capabilities: ["starting", "records"] },

  { id: "lists", name: "Shared lists", group: "everyday", about: "groceries, packing and other simple lists people tick", capabilities: ["records"], notes: ["Only ticked: CheckItem, one for each row with @Each."] },
  { id: "trackers", name: "Trackers", group: "everyday", about: "recording something again and again over time", capabilities: ["records", "charts"] },
  { id: "tasks", name: "Tasks and chores", group: "everyday", about: "jobs someone does, given to people, with days and repeats", capabilities: ["records", "people", "time"], notes: ["A duty shows who does it and who could step in with Cover."] },
  { id: "events", name: "Calendar", group: "everyday", about: "events, birthdays and dates", capabilities: ["time", "people", "records"], notes: ["Show how soon a day is with Soon and the row's date."] },
  { id: "expenses", name: "Money and expenses", group: "everyday", about: "income, bills, spending, savings and who owes whom", capabilities: ["records", "charts"], notes: ["Write every amount with @Money. A total is @Sum of the rows, never a number you work out."] },
  { id: "reminders", name: "Reminders", group: "everyday", about: "being reminded of something at a time, once or repeating", capabilities: ["time", "records"] },
  { id: "dreams", name: "Dreams", group: "everyday", about: "hopes for one person, a couple or the family", capabilities: ["charts", "records", "people"] },
  { id: "careers", name: "Career tracks", group: "everyday", about: "paths of work or learning, with steps and achievements", capabilities: ["charts", "records"] },
  { id: "milestones", name: "Milestones", group: "everyday", about: "firsts, achievements and goals", capabilities: ["charts", "media", "records"] },
  { id: "projects", name: "Projects", group: "everyday", about: "personal or shared work, with steps, notes and costs", capabilities: ["records", "charts"] },
  { id: "dependents", name: "Dependents", group: "everyday", about: "who relies on whom, for what, and who can step in", capabilities: ["people", "time", "records"], notes: ["Always say who can step in, with Cover. An empty place says Nobody."] },
  { id: "documents", name: "Documents", group: "everyday", about: "where important papers are and who knows", capabilities: ["records", "people"], notes: ["Say where a paper is kept and who knows, never what it says."], safety: ["Never show a code, a password, a number that opens something, or what a paper says."] },
  { id: "information", name: "What our home knows", group: "everyday", about: "contacts, household facts, cards about people, who is responsible for what and who can step in, how things at home are done, and what was decided and why", capabilities: ["people", "records"], notes: ["A how-to's steps go in Lines with numbered true."], safety: ["Never show a code, a password, a number that opens something, or what a paper says."] },

  { id: "family", name: "Messages, groups and the feed", group: "together", about: "private chats, groups, votes, the family feed, what two people share, and the family storybook", capabilities: ["people", "deciding", "sharing", "media", "history", "starting", "simple"] },

  { id: "medicines", name: "Medicines", group: "care", about: "what to take and when, as it was recorded", capabilities: ["simple", "records", "time"], notes: ["Show a dose only as it was recorded, from the row."], safety: ["Never suggest a dose. A medicine shows only what was recorded."] },
  { id: "appointments", name: "Doctor visits", group: "care", about: "what to bring and ask before a visit, and what was said after", capabilities: ["simple", "records", "time", "people"], notes: ["What to bring and what to ask go in Lines."] },
  { id: "routines", name: "Daily routines", group: "care", about: "a gentle shape for the day", capabilities: ["simple", "records"] },
  { id: "checkins", name: "Check-ins", group: "care", about: "a simple how are you today", capabilities: ["checkins", "simple", "people"] },

  {
    id: "planning",
    name: "Private planning",
    group: "private",
    onlyFor: ["owner", "owner_delegate"],
    privateWords: ["will planner", "what if i died", "estateplan", "estate plan", "private planning", "keepkeepsake", "keeprecipe"],
    about: "what the family would need if one of the couple couldn't be there",
  },

  { id: "web", name: "Looking things up on the web", group: "everyday", about: "finding facts and pictures on the web", capabilities: ["records", "media"] },
];

/** What someone starts with before anything is chosen for them. */
export const startsOn = (feature: Feature, role: Role) =>
  role !== "child" || feature.group === "core" || feature.group === "experience" || feature.group === "together";
