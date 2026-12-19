import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { MORE_SIGNS, type MoreSignName } from "@/components/icons/home-signs";

/*
 * More is the first place the home signs were wired in. Every row there must have a mark, and every
 * mark must be a 24px line drawing that takes the colour of the words beside it. The pilot sixteen
 * keep their own test in art-visual.test.tsx, which this one never touches.
 */

const ROWS: MoreSignName[] = [
  "profile",
  "find",
  "call",
  "medicines",
  "knows",
  "planning",
  "made",
  "away",
  "devices",
  "people",
  "features",
  "children",
  "activity",
  "money",
];

describe("the signs on More", () => {
  it("has one for every row, and no row without one", () => {
    expect(Object.keys(MORE_SIGNS).sort()).toEqual([...ROWS].sort());
  });

  it.each(ROWS)("draws %s as a 24px line in the row's own colour", (name) => {
    const Sign = MORE_SIGNS[name];
    const markup = renderToStaticMarkup(createElement(Sign));
    expect(markup).toContain('viewBox="0 0 24 24"');
    expect(markup).toContain('width="24"');
    expect(markup).toContain('height="24"');
    expect(markup).toContain('stroke="currentColor"');
    expect(markup).toContain('stroke-width="1.7"');
    expect(markup).toMatch(/<(path|circle|rect|ellipse)\b/);
  });

  it("gives Profile and People different marks", () => {
    expect(MORE_SIGNS.profile).not.toBe(MORE_SIGNS.people);
    expect(MORE_SIGNS.children).not.toBe(MORE_SIGNS.people);
  });
});
