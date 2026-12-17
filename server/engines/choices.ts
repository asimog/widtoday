import type { Need, StoryChoice, StoryShape, StoryState } from "@/shared/stories";

/**
 * Runs a playable story: says which choices are open and why others aren't, works out what a choice
 * changes, and proves that a reader can never be stuck. Plain code with no AI.
 */

const MOST_FEELING = 3;

export const begin = ({ start }: StoryShape): StoryState => ({ at: start, has: [], feelings: {}, path: [] });

export const partOf = (shape: StoryShape, key: string) => shape.parts.find((part) => part.key === key);

const meets = (state: Pick<StoryState, "has" | "feelings">, need: Need) =>
  "has" in need
    ? state.has.includes(need.has)
    : "lacks" in need
      ? !state.has.includes(need.lacks)
      : (state.feelings[need.feeling] ?? 0) >= need.least;

function whyNot(shape: StoryShape, choice: StoryChoice, need: Need) {
  if (choice.why_not) return choice.why_not;
  if ("has" in need) return `You need ${shape.items[need.has] ?? "something else"} first.`;
  if ("lacks" in need) return `You can't while you have ${shape.items[need.lacks] ?? "something"}.`;
  return `${shape.characters[need.feeling] ?? "Someone"} doesn't trust you enough yet.`;
}

/** Every choice here, each open or with the reason it isn't. */
export function choicesAt(shape: StoryShape, state: StoryState) {
  return (partOf(shape, state.at)?.choices ?? []).map((choice) => {
    const missing = (choice.needs ?? []).find((need) => !meets(state, need));
    return { id: choice.id, label: choice.label, open: !missing, why: missing ? whyNot(shape, choice, missing) : null };
  });
}

function move(state: Pick<StoryState, "has" | "feelings">, choice: StoryChoice) {
  const has = new Set(state.has);
  const feelings = { ...state.feelings };
  for (const effect of choice.does ?? []) {
    if ("gets" in effect) has.add(effect.gets);
    else if ("loses" in effect) has.delete(effect.loses);
    else {
      const next = (feelings[effect.feeling] ?? 0) + effect.by;
      feelings[effect.feeling] = Math.max(-MOST_FEELING, Math.min(MOST_FEELING, next));
    }
  }
  return { at: choice.to, has: [...has].sort(), feelings };
}

/** Takes a choice. Null if it isn't one, or isn't open. */
export function take(shape: StoryShape, state: StoryState, id: string): StoryState | null {
  const choice = partOf(shape, state.at)?.choices.find((each) => each.id === id);
  if (!choice || (choice.needs ?? []).some((need) => !meets(state, need))) return null;
  return { ...move(state, choice), path: [...state.path, `${state.at}.${id}`], said: { ...state.said, [`${state.at}.${id}`]: choice.label } };
}

/** Mistakes in how a story is put together, before asking whether it can be finished. */
function faults(shape: StoryShape): string[] {
  const found: string[] = [];
  const keys = new Set(shape.parts.map((part) => part.key));
  if (keys.size !== shape.parts.length) found.push("Two parts have the same key.");
  if (!keys.has(shape.start)) found.push(`The story starts at "${shape.start}", which isn't a part.`);
  if (!shape.parts.some((part) => part.ending)) found.push("The story has no ending.");
  const item = (key: string, where: string) => {
    if (!(key in shape.items)) found.push(`${where} uses the item "${key}", which isn't listed.`);
  };
  const character = (key: string, where: string) => {
    if (!(key in shape.characters)) found.push(`${where} uses the character "${key}", who isn't listed.`);
  };
  for (const part of shape.parts) {
    if (part.ending && part.choices.length) found.push(`"${part.key}" is an ending, so it can't have choices.`);
    if (!part.ending && part.choices.length !== 2) found.push(`"${part.key}" isn't an ending, so it needs exactly two choices.`);
    if (part.choices.length === 2 && part.choices.every((choice) => choice.needs?.length)) found.push(`Both choices in "${part.key}" need something. One must always be open.`);
    if (new Set(part.choices.map((choice) => choice.id)).size !== part.choices.length) found.push(`Two choices in "${part.key}" have the same id.`);
    for (const choice of part.choices) {
      const where = `"${choice.id}" in "${part.key}"`;
      if (!keys.has(choice.to)) found.push(`${where} leads to "${choice.to}", which isn't a part.`);
      for (const need of choice.needs ?? []) {
        if ("has" in need) item(need.has, where);
        else if ("lacks" in need) item(need.lacks, where);
        else character(need.feeling, where);
      }
      for (const effect of choice.does ?? []) {
        if ("gets" in effect) item(effect.gets, where);
        else if ("loses" in effect) item(effect.loses, where);
        else character(effect.feeling, where);
      }
    }
  }
  return found;
}

/**
 * Puts right small slips in a plan that have only one sensible answer: more than two choices, a
 * need on both, an ending with choices, and parts nobody could ever reach. Anything that changes
 * what the story means is left for `checkStory` to refuse.
 */
export function mendStory(shape: StoryShape): StoryShape {
  const parts = shape.parts.map((part) => {
    if (part.ending) return { ...part, choices: [] };
    const [first, second] = part.choices;
    if (!first || !second) return part;
    const both = first.needs?.length && second.needs?.length;
    return { ...part, choices: [first, both ? { ...second, needs: undefined, why_not: undefined } : second] };
  });
  const byKey = new Map(parts.map((part) => [part.key, part]));
  const reached = new Set<string>();
  const queue = [shape.start];
  for (const key of queue) {
    if (reached.has(key)) continue;
    reached.add(key);
    queue.push(...(byKey.get(key)?.choices.map((choice) => choice.to) ?? []));
  }
  return { ...shape, parts: parts.filter((part) => reached.has(part.key)) };
}

type Spot = Pick<StoryState, "at" | "has" | "feelings">;
const nameOf = ({ at, has, feelings }: Spot) =>
  `${at}|${[...has].sort().join(",")}|${Object.entries(feelings).filter(([, value]) => value).sort().map((each) => each.join(":")).join(",")}`;

/**
 * Proves that from everywhere a reader can get to, some ending can still be reached. `from` adds the
 * places readers have already got to, so a changed story never strands anyone. Returns what is wrong,
 * or an empty list.
 */
export function checkStory(shape: StoryShape, from: StoryState[] = [], most = 20_000): string[] {
  const wrong = faults(shape);
  if (wrong.length) return wrong;
  const lost = from.filter((state) => !partOf(shape, state.at));
  if (lost.length) return [`Someone is at "${lost[0]!.at}", which is no longer a part.`];

  const spots = new Map<string, Spot>();
  const cameFrom = new Map<string, string[]>();
  const queue: Spot[] = [begin(shape), ...from];
  for (const spot of queue) spots.set(nameOf(spot), spot);
  for (const spot of queue) {
    const here = nameOf(spot);
    for (const choice of partOf(shape, spot.at)!.choices) {
      if ((choice.needs ?? []).some((need) => !meets(spot, need))) continue;
      const next = move(spot, choice);
      const there = nameOf(next);
      cameFrom.set(there, [...(cameFrom.get(there) ?? []), here]);
      if (spots.has(there)) continue;
      if (spots.size >= most) return ["The story has too many different ways through to be sure it can always be finished."];
      spots.set(there, next);
      queue.push(next);
    }
  }

  // Walk back from the endings. Anywhere not reached this way is a place with no way out.
  const fine = new Set<string>();
  const back = [...spots].filter(([, spot]) => partOf(shape, spot.at)!.ending).map(([name]) => name);
  while (back.length) {
    const name = back.pop()!;
    if (fine.has(name)) continue;
    fine.add(name);
    back.push(...(cameFrom.get(name) ?? []));
  }
  const stuck = new Set([...spots].filter(([name]) => !fine.has(name)).map(([, spot]) => spot.at));
  const reached = new Set([...spots.values()].map((spot) => spot.at));
  return [
    ...[...stuck].map((at) => `A reader can get stuck at "${at}" with no way to reach an ending.`),
    ...shape.parts.filter((part) => !reached.has(part.key)).map((part) => `Nobody can ever reach "${part.key}".`),
  ];
}
