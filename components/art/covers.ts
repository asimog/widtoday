import { seeded } from "@/shared/seed";
import type { Picture, Style } from "./doodle/draw";
import type { Cover } from "@/shared/stories";
import { PLACES, TIMES, type PlaceName, type Time } from "./doodle/places";

/** How the cover of each kind of thing is drawn. The same thing always has the same cover. */
const LOOKS: Record<string, Style> = { story: "storybook", discover: "comic", app: "comic", make: "storybook", memory: "ink", learn: "comic", module: "storybook" };
const isPlace = (word: string | undefined): word is PlaceName => (PLACES as readonly string[]).includes(word ?? "");
const isTime = (word: string | undefined): word is Time => (TIMES as readonly string[]).includes(word ?? "");
/** `from` is where a story begins, when that is known. */
export const coverOf = (id: string, style: Style, from?: Cover): Picture => ({ style, place: isPlace(from?.place) ? from.place : seeded(`cover ${id}`).pick(PLACES), time: isTime(from?.time) ? from.time : "day", people: [], layer: "both" });
export const coverFor = (kind: string, id: string) => coverOf(id, LOOKS[kind] ?? "storybook");
