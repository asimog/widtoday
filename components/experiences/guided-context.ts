import { createContext } from "react";

/** Two looks for the same story: 8-bit, or a console for detectives and space. The reader can swap them. */
export const GuidedLook = createContext<"eight_bit" | "console">("eight_bit");
/** The app says which of the two can be taken, and why one can't. */
export const Open = createContext<{ first: string | null; second: string | null; busy: boolean }>({ first: null, second: null, busy: false });
