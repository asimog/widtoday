import type { CardId } from "@/shared/experiences";
import { seeded } from "@/shared/seed";
import type { Picture, Style } from "./doodle/draw";
import type { Cover } from "@/shared/stories";
import { PLACES, TIMES, type PlaceName, type Time } from "./doodle/places";

/** How the cover of each kind of thing is drawn. The same thing always has the same cover. */
const LOOKS: Record<string, Style> = { story: "storybook", discover: "comic", app: "comic", make: "storybook", treasure: "ink", module: "storybook" };
const isPlace = (word: string | undefined): word is PlaceName => (PLACES as readonly string[]).includes(word ?? "");
const isTime = (word: string | undefined): word is Time => (TIMES as readonly string[]).includes(word ?? "");
/** `from` is where a story begins, when that is known. */
export const coverOf = (id: string, style: Style, from?: Cover): Picture => ({ style, place: isPlace(from?.place) ? from.place : seeded(`cover ${id}`).pick(PLACES), time: isTime(from?.time) ? from.time : "day", people: [], layer: "both" });
export const coverFor = (kind: string, id: string) => coverOf(id, LOOKS[kind] ?? "storybook");

/** A small drawn scene for each card, so it can be understood without reading. */
export const CARD_PICTURES: Record<CardId, Picture> = {
  story: { style: "storybook", place: "forest", time: "evening", people: [], layer: "both" },
  guided: { style: "pixel", place: "castle", time: "day", people: [], layer: "both" },
  discover: { style: "comic", place: "space", time: "night", people: [], layer: "both" },
  make: { style: "storybook", place: "garden", time: "morning", people: [], layer: "both" },
  treasure: { style: "ink", place: "bedroom", time: "evening", people: [], layer: "both" },
};
