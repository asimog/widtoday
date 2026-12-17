"use client";

import { useEffect, useRef } from "react";

/** Back, where they are, and Next: the same for every story that is turned by hand. The arrow keys work too. */
export function Turning({ at, of, what, go, where }: { at: number; of: number; what: string; go: (by: 1 | -1) => void; where?: string }) {
  const move = useRef(go);
  useEffect(() => void (move.current = go));
  useEffect(() => {
    const press = (event: KeyboardEvent) => {
      if ((event.target as HTMLElement).closest?.("input, textarea, select, [role=dialog]")) return;
      if (event.key === "ArrowRight") move.current(1);
      if (event.key === "ArrowLeft") move.current(-1);
    };
    addEventListener("keydown", press);
    return () => removeEventListener("keydown", press);
  }, []);
  return (
    <nav className="wt-turn" aria-label={what}>
      <button type="button" className="wt-button" data-style="quiet" disabled={at <= 1} onClick={() => go(-1)}>Back</button>
      <span aria-live="polite">{where ?? `${at} of ${of}`}</span>
      <button type="button" className="wt-button" disabled={at >= of} onClick={() => go(1)}>Next</button>
    </nav>
  );
}
