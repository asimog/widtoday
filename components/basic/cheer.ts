import { confetti, fire } from "react-rewards";

/** A short burst from the button that was pressed. It draws above the page and changes nothing on it. */
export const throwConfetti = (from: HTMLElement) => void fire(confetti, { origin: from });
