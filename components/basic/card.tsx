"use client";

import { isValidElement, type ReactNode } from "react";
import { ChevronRight, type LucideIcon } from "lucide-react";
import { shown, usePress } from "@/components/kit";
import { Face } from "./face";
import { Picture } from "./bits";

/* The old cards keep their exact look, so a saved screen opens as it was. Their helpers now live in
 * `bits.tsx` and the general Cover is in `pieces.tsx`; both are re-exported here for the catalogue. */
export { isFile, money, namesIn, who } from "./bits";
export { Picture } from "./bits";

/** Every old card in the catalogue has the same bones, so any of them can stand beside any other. */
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
