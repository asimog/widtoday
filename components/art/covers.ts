import type { CardId } from "@/shared/experiences";
import { seeded } from "@/shared/seed";
import type { Picture, Style } from "./doodle/draw";
import { PLACES } from "./doodle/places";

/** How the cover of each kind of thing is drawn. The same thing always has the same cover. */
const LOOKS: Record<string, Style> = { story: "storybook", discover: "comic", app: "comic", make: "storybook", treasure: "ink", module: "storybook" };
export const coverOf = (id: string, style: Style): Picture => ({ style, place: seeded(`cover ${id}`).pick(PLACES), time: "day", people: [], layer: "both" });
export const coverFor = (kind: string, id: string) => coverOf(id, LOOKS[kind] ?? "storybook");

/** A small drawn scene for each card, so it can be understood without reading. */
export const CARD_PICTURES: Record<CardId, Picture> = {
  story: { style: "storybook", place: "forest", time: "evening", people: [], layer: "both" },
  guided: { style: "pixel", place: "castle", time: "day", people: [], layer: "both" },
  discover: { style: "comic", place: "space", time: "night", people: [], layer: "both" },
  make: { style: "storybook", place: "garden", time: "morning", people: [], layer: "both" },
  treasure: { style: "ink", place: "bedroom", time: "evening", people: [], layer: "both" },
};
