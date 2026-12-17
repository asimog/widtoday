import type { Item, World } from "./types";

type Piece = { typeName?: string; props?: Record<string, unknown> };
const isPiece = (value: unknown): value is Required<Piece> => typeof value === "object" && value !== null && "typeName" in value && "props" in value;

/** Turns what a program wrote inside a World into plain things and laws. Anything not there yet is left out. */
export function itemsFrom(value: unknown): Item[] {
  return [value].flat(4).filter(isPiece).map(({ typeName, props }) => {
    const item: Item = { ...Object.fromEntries(Object.entries(props).filter(([, each]) => each !== null && each !== undefined)), is: typeName };
    return Array.isArray(props.parts) ? { ...item, parts: itemsFrom(props.parts) } : item;
  });
}
export const worldFrom = (props: Record<string, unknown>): World => ({ items: itemsFrom(props.things), pace: typeof props.pace === "number" ? props.pace : null });
