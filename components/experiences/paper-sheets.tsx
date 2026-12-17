"use client";

import { createContext, type ReactNode } from "react";

/** True while a story is laid out for a printer: every page at once, with nothing to press. */
export const Printing = createContext(false);

export const PrintedPhoto = ({ file }: { file: string }) =>
  // eslint-disable-next-line @next/next/no-img-element -- It comes through our own permission check, so no optimiser may keep a copy.
  /^[\w-]{8,}$/.test(file) ? <img className="wt-page-photo" src={`/api/files/${file}`} alt="" /> : null;

/** A cover and one sheet for each page. The same for every way a story is told. */
export function Sheets({ title, pages }: { title?: string; pages: { heading?: string; words: string; picture: ReactNode }[] }) {
  return (
    <>
      {title && (
        <section className="wt-sheet" data-cover>
          {pages[0]?.picture}
          <h1>{title}</h1>
        </section>
      )}
      {pages.map((page, index) => (
        <section key={index} className="wt-sheet">
          {page.picture}
          {page.heading && <h2>{page.heading}</h2>}
          <p>{page.words}</p>
        </section>
      ))}
    </>
  );
}
