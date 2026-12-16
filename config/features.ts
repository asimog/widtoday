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
   * `experience` and nothing that is `everyday` or `care`, until the Owner or OwnerDelegate chooses.
   */
  group: "core" | "experience" | "everyday" | "care" | "private";
  onlyFor?: readonly Role[];
  /** Words that must never reach anyone outside `onlyFor`. */
  privateWords?: string[];
  /** Components only this feature needs. The AI is told about them only when a request uses it. */
  components?: string[];
  /** When the AI should use it, in a few words. */
  about?: string;
};

export const features: Feature[] = [
  { id: "household", name: "Running the household", group: "core" },

  { id: "modules", name: "Make your own modules", group: "experience", about: "any module or app" },
  { id: "stories", name: "Stories", group: "experience", about: "told and playable stories" },
  { id: "characters", name: "Characters and worlds", group: "experience", about: "characters, worlds and places to reuse in stories and pictures" },
  { id: "science", name: "Science and discovery", group: "experience", about: "molecules, planets and how things work, with trusted facts" },
  { id: "studio", name: "Art and inventions", group: "experience", about: "drawings, pictures, sounds and inventions" },
  { id: "memories", name: "Memories and albums", group: "experience", about: "memories, recordings, photos, albums, books and treasured objects" },
  { id: "collections", name: "Collections and quests", group: "experience", about: "things someone has made, found or finished" },

  { id: "lists", name: "Shared lists", group: "everyday", about: "groceries, packing and other simple lists people tick" },
  { id: "trackers", name: "Trackers", group: "everyday", about: "recording something again and again over time" },
  { id: "tasks", name: "Tasks and chores", group: "everyday", about: "jobs someone does, given to people, with days and repeats" },
  { id: "events", name: "Calendar", group: "everyday", about: "events, birthdays and dates" },
  { id: "expenses", name: "Money and expenses", group: "everyday", about: "income, bills, spending, savings and who owes whom" },
  { id: "web", name: "Looking things up on the web", group: "everyday", about: "finding facts and pictures on the web" },
];

/** What someone starts with before anything is chosen for them. */
export const startsOn = (feature: Feature, role: Role) =>
  role !== "child" || feature.group === "core" || feature.group === "experience";
