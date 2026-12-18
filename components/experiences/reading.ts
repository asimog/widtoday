import { createContext } from "react";

/**
 * Where the reader is, and a way to say they moved. The app saves it, not the story. `more` says the
 * story has pages still being written, so its last page isn't the end yet.
 */
export const Reading = createContext<{ page: number; onPage: (page: number, of: number) => void; more?: boolean }>({ page: 0, onPage: () => {} });
