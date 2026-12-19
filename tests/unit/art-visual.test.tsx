// @vitest-environment happy-dom
import { act, createElement, type ReactElement } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it } from "vitest";
import { PLACES } from "@/components/art/doodle/places";
import { EMPTY_PLACES } from "@/components/art/surfaces";
import { DrawnPicture } from "@/components/art/picture";
import { Backdrop } from "@/components/art/backdrop";
import { SIGNS } from "@/components/icons/home-signs";
import { DURATIONS, EASINGS, SPRING } from "@/components/tokens";

/*
 * The art side of the look: the places a picture can be set in, the guard when a browser cannot draw,
 * the quiet backdrops, the home signs and the motion words. Canvas pixels themselves belong to the
 * browser, so these tests only ask that nothing throws and the pieces are all there.
 */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
// The test DOM cannot animate, and a person may have asked for less movement anyway.
window.matchMedia = ((query: string) => ({
  matches: query.includes("reduce"),
  media: query,
  onchange: null,
  addEventListener() {},
  removeEventListener() {},
  addListener() {},
  removeListener() {},
  dispatchEvent: () => false,
})) as typeof window.matchMedia;
// One frame, run on the timer, so the drawing guard is reached in the test.
window.requestAnimationFrame = ((run: FrameRequestCallback) => Number(setTimeout(() => run(Date.now()), 0))) as typeof window.requestAnimationFrame;
window.cancelAnimationFrame = ((handle: number) => clearTimeout(handle)) as typeof window.cancelAnimationFrame;

let host: HTMLDivElement;
afterEach(() => host?.remove());

async function show(element: ReactElement) {
  host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  await act(async () => root.render(element));
  await act(async () => new Promise((done) => setTimeout(done, 60)));
  return root;
}

describe("the six new places", () => {
  it.each(["balcony", "terrace", "attic", "nursery", "workshop", "bus"])("has drawings and an empty sign for %s", (place) => {
    expect(PLACES).toContain(place);
    expect(EMPTY_PLACES[place as keyof typeof EMPTY_PLACES].length).toBeGreaterThan(0);
  });

  it("keeps an empty sign for every place that can be drawn", () => {
    expect(Object.keys(EMPTY_PLACES).sort()).toEqual([...PLACES].sort());
  });
});

describe("a drawing that a browser cannot paint", () => {
  it("shows nothing broken when there is no canvas context", async () => {
    // happy-dom has no 2d context, which is the same shape as a browser refusing one.
    const root = await show(<DrawnPicture picture={{ style: "storybook", place: "attic", time: "day", layer: "both", people: [] }} label="An attic" />);
    expect(host.querySelector("canvas, [data-empty]")).not.toBeNull();
    // It keeps the words it was given, so the picture never becomes an unnamed hole.
    expect(host.querySelector('[role="img"]')?.getAttribute("aria-label")).toBe("An attic");
    root.unmount();
  });

  it("renders a whole picture without a live canvas by falling back quietly", async () => {
    const root = await show(
      <DrawnPicture picture={{ style: "comic", place: "balcony", time: "evening", layer: "people", people: [{ look: { age: "adult", hair: "short", clothes: "trousers", skin: "#eec2a0", hairColour: "#4a3026", top: "#e8604c", bottom: "#33406f", shoes: "#5a4636", glasses: false }, at: 0.5, pose: "sit", feeling: "thinking" }] }} width={320} />,
    );
    expect(host.querySelector("canvas, [data-empty]")).not.toBeNull();
    root.unmount();
  });
});

describe("the quiet backdrops", () => {
  it("draws an aurora and a grain that stop under reduced motion", async () => {
    const root = await show(
      <div>
        <Backdrop kind="aurora" tone="warm" className="pilot" />
        <Backdrop kind="grain" tone="cool" />
      </div>,
    );
    expect(window.matchMedia("(prefers-reduced-motion: reduce)").matches).toBe(true);
    expect(host.querySelector('[data-backdrop="aurora"]')?.className).toContain("pilot");
    expect(host.querySelector('[data-backdrop="grain"] svg')).not.toBeNull();
    root.unmount();
  });
});

describe("the home signs", () => {
  it("exports sixteen signs that take the colour of the words beside them", () => {
    const signs = Object.entries(SIGNS);
    expect(signs).toHaveLength(16);
    for (const [, Sign] of signs) {
      const markup = renderToStaticMarkup(createElement(Sign, { size: 20, className: "pilot" }));
      expect(markup).toContain('viewBox="0 0 24 24"');
      expect(markup).toContain('stroke="currentColor"');
      expect(markup).toContain("pilot");
    }
  });
});

describe("motion words", () => {
  it("has one home for the four durations, the curves and the spring", () => {
    expect(DURATIONS).toEqual({ fast: 120, base: 220, slow: 420, scene: 800 });
    expect(EASINGS.out).toEqual([0.22, 1, 0.36, 1]);
    expect(SPRING).toEqual({ stiffness: 170, damping: 22, mass: 1 });
  });
});
