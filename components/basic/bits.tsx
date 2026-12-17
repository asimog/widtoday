"use client";

import type { ReactNode } from "react";
import { shown } from "@/components/kit";
import { Face } from "./face";

/** Small shared bits, so a piece, a card and an old card all say a name the same way. */

const FILE = /^[\w-]{8,}$/;
export const isFile = (value: unknown) => FILE.test(shown(value));

export const Picture = ({ file, alt }: { file: unknown; alt: string }) =>
  // eslint-disable-next-line @next/next/no-img-element -- It comes through our own permission check, so no optimiser may keep a copy.
  isFile(file) ? <img src={`/api/files/${shown(file)}`} alt={alt} loading="lazy" /> : null;

export const listed = (value: unknown) => (Array.isArray(value) ? value : [value]).map(shown).filter(Boolean);

/** Names written the way people say them. */
export const namesIn = (value: unknown) => {
  const names = listed(value);
  return names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` : (names[0] ?? "");
};

/** People as their faces and names. Nothing at all when there is nobody, so the line goes too. */
export const who = (value: unknown): ReactNode => {
  const names = [...new Set(listed(value))];
  return names.length ? <span className="wt-who">{names.map((name) => <span key={name}><Face name={name} />{name}</span>)}</span> : "";
};

export const money = (value: unknown) =>
  typeof value === "number" ? value.toLocaleString("en", { maximumFractionDigits: Number.isInteger(value) ? 0 : 2 }) : shown(value);
