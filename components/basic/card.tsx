"use client";

import { isValidElement, type ReactNode } from "react";
import { ArrowRight, ChevronRight, type LucideIcon } from "lucide-react";
import { shown, usePress } from "@/components/kit";
import { Face } from "./face";

/** Every card in the catalogue has the same bones, so any of them can stand beside any other. */
export type Line = [label: string, value: unknown];
type Look = {
  title: unknown; icon?: LucideIcon; person?: unknown; photo?: unknown; lines?: Line[]; note?: unknown; badge?: unknown; tone?: "normal" | "good" | "bad" | null; amount?: unknown;
  /** A quiet line under the title, such as whose it was. */
  under?: unknown;
  /** The name of the component, so its own look can be given in CSS. */
  kind: string; action?: unknown;
  /** What the button says. Left out, pressing anywhere on the card opens it. */
  doing?: string; children?: ReactNode;
};
const FILE = /^[\w-]{8,}$/;
export const isFile = (value: unknown) => FILE.test(shown(value));
export const Picture = ({ file, alt }: { file: unknown; alt: string }) =>
  // eslint-disable-next-line @next/next/no-img-element -- It comes through our own permission check, so no optimiser may keep a copy.
  isFile(file) ? <img src={`/api/files/${shown(file)}`} alt={alt} loading="lazy" /> : null;

const listed = (value: unknown) => (Array.isArray(value) ? value : [value]).map(shown).filter(Boolean);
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
export const money = (value: unknown) => (typeof value === "number" ? value.toLocaleString("en", { maximumFractionDigits: Number.isInteger(value) ? 0 : 2 }) : shown(value));

/** Who does something, and who could instead. An empty place is easy to see. */
export function Cover({ first, does, second, could }: { first: unknown; does: string; second: unknown; could: string }) {
  const place = (name: string, what: string) => (
    <span data-nobody={!name}>{name ? <Face name={name} /> : <i aria-hidden>?</i>}<span><b>{name || "Nobody"}</b><small>{what}</small></span></span>
  );
  return <div className="wt-pair">{place(shown(first), does)}<ArrowRight aria-hidden />{place(shown(second), could)}</div>;
}

export function Card({ title, icon: Icon, person, photo, lines = [], note, badge, tone, amount, under, kind, action, doing, children }: Look) {
  const { press, busy } = usePress(doing ?? title, action);
  const said = lines.filter(([, value]) => isValidElement(value) || shown(value) !== "");
  const opens = Boolean(action) && !doing;
  return (
    <article className="wt-card" data-kind={kind} data-tone={tone ?? "normal"} data-opens={opens || undefined}>
      <Picture file={photo} alt={shown(title)} />
      <header>
        {shown(person) ? <Face name={shown(person)} /> : Icon && <i aria-hidden><Icon /></i>}
        <div>
          <strong>{opens ? <button type="button" aria-busy={busy} onClick={() => void press()}>{shown(title)}</button> : shown(title)}</strong>
          {shown(under) && <small>{shown(under)}</small>}
          {shown(badge) && <span className="wt-badge" data-tone={tone ?? "normal"}>{shown(badge)}</span>}
        </div>
        {shown(amount) && <b>{shown(amount)}</b>}
        {opens && <ChevronRight className="wt-go" aria-hidden />}
      </header>
      {shown(note) && <p>{shown(note)}</p>}
      {said.length > 0 && <dl>{said.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{isValidElement(value) ? value : shown(value)}</dd></div>)}</dl>}
      {children}
      {Boolean(action) && doing && <button type="button" className="wt-button" data-style="quiet" aria-busy={busy} onClick={() => void press()}>{doing}</button>}
    </article>
  );
}
