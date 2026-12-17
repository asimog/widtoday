/** Small sums with colours written as #rrggbb. */
const parts = (hex: string) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16)) as [number, number, number];
const hex = (rgb: number[]) => `#${rgb.map((each) => Math.round(Math.max(0, Math.min(255, each))).toString(16).padStart(2, "0")).join("")}`;

export function mix(one: string, other: string, share: number) {
  const [a, b] = [parts(one), parts(other)];
  return hex(a.map((each, at) => each + (b[at]! - each) * share));
}
/** The colour in shadow: darker, and a little cooler, the way painters do it. */
export const shadeOf = (colour: string, depth = 0.28) => mix(colour, "#2a2350", depth);
export const lighter = (colour: string, share = 0.3) => mix(colour, "#ffffff", share);
