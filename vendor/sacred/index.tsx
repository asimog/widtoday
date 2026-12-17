"use client";

/* From Sacred by Internet Development (MIT): see LICENSE. Only the parts we use, as real buttons. Its
   global styles are left out, because they restyle the whole page; `.wt-guided` sets what these need. */
import type { ReactNode } from "react";
import button from "./ActionButton.module.css";
import card from "./CardDouble.module.css";

export function ActionButton({ hotkey, children, disabled, onClick }: { hotkey?: string; children: ReactNode; disabled?: boolean; onClick: () => void }) {
  return (
    <button type="button" className={button.root} disabled={disabled} onClick={onClick}>
      {hotkey && <span className={button.hotkey}>{hotkey}</span>}
      <span className={button.content}>{children}</span>
    </button>
  );
}

export function CardDouble({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className={card.card}>
      <header className={card.action}>
        <div className={card.left} aria-hidden="true" />
        <h1 className={card.title}>{title}</h1>
        <div className={card.right} aria-hidden="true" />
      </header>
      <section className={card.children}>{children}</section>
    </div>
  );
}
