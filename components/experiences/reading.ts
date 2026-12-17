import { createContext } from "react";

/** Where the reader is, and a way to say they moved. The app saves it, not the story. */
export const Reading = createContext<{ page: number; onPage: (page: number, of: number) => void }>({ page: 0, onPage: () => {} });
