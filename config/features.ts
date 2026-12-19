import type { Role } from "@/server/people";

/**
 * Features are who may use what: each can be turned on, off or "ask first" for the household or one
 * person. Adding one here gives it its settings, its place in search and its tools. `onlyFor` hides
 * a feature completely from every other role: they get the same answer as for something that doesn't
 * exist. How the AI makes screens about each one is in shared/domains.ts, under the same id.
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
};

export const features: Feature[] = [
  { id: "household", name: "Running the household", group: "core" },

  { id: "modules", name: "Make your own modules", group: "experience" },
  { id: "stories", name: "Stories", group: "experience" },
  { id: "characters", name: "Characters and worlds", group: "experience" },
  { id: "science", name: "Science and discovery", group: "experience" },
  { id: "learning", name: "Learning with a tutor", group: "experience" },
  { id: "studio", name: "Scrapbooks, cards and drawings", group: "experience" },
  { id: "memories", name: "Memories and albums", group: "experience" },
  { id: "collections", name: "Collections and quests", group: "experience" },

  { id: "lists", name: "Shared lists", group: "everyday" },
  { id: "trackers", name: "Trackers", group: "everyday" },
  { id: "tasks", name: "Tasks and chores", group: "everyday" },
  { id: "events", name: "Calendar", group: "everyday" },
  { id: "expenses", name: "Money and expenses", group: "everyday" },
  { id: "reminders", name: "Reminders", group: "everyday" },
  { id: "dreams", name: "Dreams", group: "everyday" },
  { id: "careers", name: "Career tracks", group: "everyday" },
  { id: "milestones", name: "Milestones", group: "everyday" },
  { id: "projects", name: "Projects", group: "everyday" },
  { id: "dependents", name: "Dependents", group: "everyday" },
  { id: "documents", name: "Documents", group: "everyday" },
  { id: "information", name: "What our home knows", group: "everyday" },
  { id: "weather", name: "Weather", group: "everyday" },

  { id: "family", name: "Messages, groups and the feed", group: "together" },

  { id: "medicines", name: "Medicines", group: "care" },
  { id: "appointments", name: "Doctor visits", group: "care" },
  { id: "routines", name: "Daily routines", group: "care" },
  { id: "checkins", name: "Check-ins", group: "care" },

  {
    id: "planning",
    name: "Private planning",
    group: "private",
    onlyFor: ["owner", "owner_delegate"],
    privateWords: ["will planner", "what if i died", "estateplan", "estate plan", "private planning", "keepkeepsake", "keeprecipe"],
  },

  { id: "web", name: "Looking things up on the web", group: "everyday" },
];

/** What someone starts with before anything is chosen for them. */
export const startsOn = (feature: Feature, role: Role) =>
  role !== "child" || feature.group === "core" || feature.group === "experience" || feature.group === "together";
