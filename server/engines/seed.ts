/**
 * Numbers that look random but always come out the same for the same seed. Drawn art depends on this:
 * the same kind and seed must always give the same picture, on every device and in every year.
 */
export function seeded(seed: string | number) {
  // Turns any seed into a number, then steps it along. Never change either: saved pictures would change.
  let state = 2166136261;
  for (const letter of String(seed)) state = Math.imul(state ^ letter.codePointAt(0)!, 16777619);
  const next = () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
  return {
    /** From `from` up to, but not including, `to`. */
    between: (from: number, to: number) => from + next() * (to - from),
    /** A whole number, both ends included. */
    whole: (from: number, to: number) => from + Math.floor(next() * (to - from + 1)),
    pick: <T>(list: readonly T[]): T => list[Math.floor(next() * list.length)]!,
    chance: (share: number) => next() < share,
  };
}
