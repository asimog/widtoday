import { confetti, fire } from "react-rewards";

/**
 * Celebration is made of the same paper as what was made. Every burst uses these colours, so a
 * milestone looks like the rest of the home and never like a different app.
 */
const PAPER = ["#f4ead5", "#f2a35b", "#f0679f", "#7d86ff", "#4ccb7a"] as const;

/** A short burst from the button that was pressed. It draws above the page and changes nothing on it. */
export const throwConfetti = (from: HTMLElement) =>
  void fire(confetti, {
    origin: from,
    config: { colors: PAPER, count: 26, size: 9, spread: 110, gravity: 1350, drag: 1.35, lifetime: 2400 },
  });
