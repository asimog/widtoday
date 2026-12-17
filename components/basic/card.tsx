"use client";

import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { shown, usePress } from "@/components/kit";
import { Face } from "./face";

/** Every card in the catalogue has the same bones, so any of them can stand beside any other. */
export type Line = [label: string, value: unknown];
type Look = {
  title: unknown; icon?: LucideIcon; person?: unknown; photo?: unknown; lines?: Line[]; note?: unknown; badge?: unknown; tone?: "normal" | "good" | "bad" | null; amount?: unknown;
  /** The name of the component, so its own look can be given in CSS. */
  kind: string; action?: unknown; doing?: string; children?: ReactNode;
};
const FILE = /^[\w-]{8,}$/;
export const isFile = (value: unknown) => FILE.test(shown(value));
export const Picture = ({ file, alt }: { file: unknown; alt: string }) =>
  // eslint-disable-next-line @next/next/no-img-element -- It comes through our own permission check, so no optimiser may keep a copy.
  isFile(file) ? <img src={`/api/files/${shown(file)}`} alt={alt} loading="lazy" /> : null;

export function Card({ title, icon: Icon, person, photo, lines = [], note, badge, tone, amount, kind, action, doing, children }: Look) {
  const { press, busy } = usePress(doing ?? title, action);
  const said = lines.filter(([, value]) => shown(value) !== "");
  return (
    <article className="wt-card" data-kind={kind} data-tone={tone ?? "normal"}>
      <Picture file={photo} alt={shown(title)} />
      <header>
        {shown(person) ? <Face name={shown(person)} /> : Icon && <i aria-hidden><Icon /></i>}
        <div><strong>{shown(title)}</strong>{shown(badge) && <span className="wt-badge" data-tone={tone ?? "normal"}>{shown(badge)}</span>}</div>
        {shown(amount) && <b>{shown(amount)}</b>}
      </header>
      {shown(note) && <p>{shown(note)}</p>}
      {said.length > 0 && <dl>{said.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{shown(value)}</dd></div>)}</dl>}
      {children}
      {Boolean(action) && <button type="button" className="wt-button" data-style="quiet" aria-busy={busy} onClick={() => void press()}>{doing ?? "Open"}</button>}
    </article>
  );
}
/** Names written the way people say them. */
export const namesIn = (value: unknown) => {
  const names = (Array.isArray(value) ? value : [value]).map(shown).filter(Boolean);
  return names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` : (names[0] ?? "");
};
export const money = (value: unknown) => (typeof value === "number" ? value.toLocaleString("en", { maximumFractionDigits: Number.isInteger(value) ? 0 : 2 }) : shown(value));
