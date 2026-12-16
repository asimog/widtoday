import type { Role } from "@/server/people";

/**
 * Features are data. Turning one off removes it from pages, suggestions, search and the AI's
 * choices. `onlyFor` hides a feature completely from every other role: they get the same
 * answer as for something that doesn't exist.
 */
export type Feature = {
  id: string;
  name: string;
  onlyFor?: readonly Role[];
  /** Part of running WidToday itself, so it can't be turned off and isn't listed. */
  always?: boolean;
  /** Words that must never reach anyone outside `onlyFor`. */
  privateWords?: string[];
};

export const features: Feature[] = [
  { id: "household", name: "Running the household", always: true },
  { id: "modules", name: "Make your own modules" },
  { id: "lists", name: "Shared lists" },
  { id: "trackers", name: "Trackers" },
];
