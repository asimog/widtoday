// @vitest-environment happy-dom
import { renderToString } from "react-dom/server";
import { Renderer } from "@openuidev/react-lang";
import { afterEach, describe, expect, it, vi } from "vitest";
import { basicComponents, basicGroups } from "@/components/basic/components";
import { moduleLibrary } from "@/components/library";
import { world3dFor } from "@/components/experiences/lab";
import { REGISTRY } from "@/components/registry";
import type { World } from "@/shared/lab/types";

/*
 * The visual pieces added in VISUAL-PLAN phases 2 and 3: PersonCard, Gallery and the Recipe card,
 * plus the pure rule that decides when the 3D lab may be offered. Everything renders in happy-dom
 * with the module library; no WebGL is created here.
 */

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

if (typeof globalThis.ResizeObserver === "undefined") {
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
}
if (typeof globalThis.IntersectionObserver === "undefined") {
  globalThis.IntersectionObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
    takeRecords() {
      return [];
    }
    root = null;
    rootMargin = "";
    thresholds = [];
  } as unknown as typeof IntersectionObserver;
}

const render = (program: string) =>
  renderToString(<Renderer library={moduleLibrary("INR")} response={program} isStreaming={false} toolProvider={{}} onAction={vi.fn()} />).replaceAll("<!-- -->", "");

afterEach(() => vi.restoreAllMocks());

describe("PersonCard", () => {
  const program = `root = Panel("People", [sam, maya])
sam = PersonCard("Sam", "Partner", @ToAssistant("Open Sam"), "Grows the tomatoes", "photo-12345678", [{label: "Birthday", value: "4 May"}, {label: "Loves", value: "gardening"}], ["Owner", "Gardener"], false)
maya = PersonCard("Maya", "Keeper of the garden gate", @ToAssistant("Open Maya"), null, null, null, ["Child"], true)`;

  it("draws a person with a photo, their role, facts and tags, and one place to press", () => {
    const html = render(program);
    expect(html).toContain("wt-person-card");
    expect(html).toContain("Sam");
    expect(html).toContain("Partner");
    expect(html).toContain("Birthday");
    expect(html).toContain("4 May");
    expect(html).toContain("Owner");
    expect(html).toContain("/api/files/photo-12345678?preview");
    expect(html).toContain("wt-card-open");
  });

  it("takes an unexpected role in words, and a compact card", () => {
    const html = render(program);
    expect(html).toContain("Keeper of the garden gate");
    expect(html).toContain('data-compact="true"');
    expect(html).toContain("Maya");
  });
});

describe("Gallery", () => {
  it("lays photos out, captions them, and offers one action for the album", () => {
    const html = render(`root = Panel("Photos", [gallery])
gallery = Gallery(["photo-12345678", "photo-87654321"], ["In the garden", "At the beach"], "grid", @ToAssistant("Open the album"), "Garden photos")`);
    expect(html).toContain("wt-gallery");
    expect(html).toContain('data-layout="grid"');
    expect(html).toContain("In the garden");
    expect(html).toContain("At the beach");
    expect(html).toContain("/api/files/photo-12345678?preview");
    expect(html).toContain("Garden photos");
    expect(html).toContain("react-photo-album--photo");
  });

  it("says when there are no photos yet", () => {
    const html = render(`root = Panel("Photos", [gallery])
gallery = Gallery([], null, null, null, "No photos from the trip")`);
    expect(html).toContain("No photos from the trip");
  });
});

describe("Recipe", () => {
  it("keeps the quiet row when there is no photo and no steps", () => {
    const html = render(`root = Panel("Recipes", [row])
row = Recipe("Dal", "Nani", 30, 4, ["Lentils", "Turmeric"], null)`);
    expect(html).toContain("wt-recipe-row");
    expect(html).not.toContain("wt-recipe-card");
    expect(html).toContain("Dal");
    expect(html).toContain("From Nani");
  });

  it("is a card when it has a photo or steps, with two ingredients in sight", () => {
    const html = render(`root = Panel("Recipes", [card])
card = Recipe("Kheer", "Nani", 40, 6, ["Rice", "Milk", "Sugar", "Cardamom"], ["Wash the rice", "Simmer gently", "Chill"], "photo-12345678")`);
    expect(html).toContain("wt-recipe-card");
    expect(html).toContain('data-card="true"');
    expect(html).toContain("/api/files/photo-12345678");
    expect(html).toContain("2 more");
    expect(html).toContain("How to make it");
    expect(html).toContain("Wash the rice");
  });
});

describe("registry and prompt groups", () => {
  it("registers PersonCard and Gallery as capability cards", () => {
    expect(REGISTRY.PersonCard).toEqual({ tier: "capability", capability: "people", holds: "card" });
    expect(REGISTRY.Gallery).toEqual({ tier: "capability", capability: "media", holds: "card", presses: true });
    expect(REGISTRY.Recipe).toEqual({ tier: "domain", holds: "piece" });
  });

  it("offers them in the library and in the prompt groups where they belong", () => {
    const names = basicComponents.map((each) => each.name);
    expect(names).toEqual(expect.arrayContaining(["PersonCard", "Gallery"]));
    const people = basicGroups.find((group) => group.name === "People");
    const photos = basicGroups.find((group) => group.name === "Photos and voices");
    expect(people?.components).toContain("PersonCard");
    expect(photos?.components).toContain("Gallery");
    expect(people?.notes?.join(" ")).toContain("one place to press");
    expect(photos?.notes?.join(" ")).toContain("Gallery");
  });
});

describe("world3dFor", () => {
  const world = (items: World["items"]): World => ({ items });

  it("accepts one ball, a ramp and downward gravity", () => {
    const found = world3dFor(world([
      { is: "Thing", id: "ball", kilograms: 1, at: [0, 3] },
      { is: "Surface", id: "ramp", at: [0, 0], length: 4, tilt: 18 },
      { is: "Gravity", kind: "down", strength: 9.8 },
    ]));
    expect(found).not.toBeNull();
    expect(found!.gravity).toBe(9.8);
    expect(found!.ball).toMatchObject({ id: "ball", mass: 1 });
    expect(found!.surface).toMatchObject({ length: 4, tilt: 18 });
    expect(found!.ball.at[1]).toBeGreaterThan(0);
  });

  it("accepts a ball with only the ground", () => {
    const found = world3dFor(world([{ is: "Thing", id: "ball", at: [0, 3] }]));
    expect(found).not.toBeNull();
    expect(found!.surface).toBeNull();
    expect(found!.gravity).toBeCloseTo(9.81);
  });

  it("starts a ball on the surface it names", () => {
    const found = world3dFor(world([
      { is: "Thing", id: "ball", kilograms: 1, on: "ramp" },
      { is: "Surface", id: "ramp", at: [0, 2], length: 4, tilt: 0 },
    ]));
    expect(found).not.toBeNull();
    expect(found!.ball.at[1]).toBeGreaterThan(2);
  });

  it.each([
    ["two things", [{ is: "Thing", id: "a", at: [0, 3] }, { is: "Thing", id: "b", at: [1, 3] }]],
    ["a box", [{ is: "Thing", id: "a", shape: "box", at: [0, 3] }]],
    ["a wheel", [{ is: "Thing", id: "a", at: [0, 3] }, { is: "Wheel", id: "gear", radius: 1, at: [0, 0] }]],
    ["air", [{ is: "Thing", id: "a", at: [0, 3] }, { is: "Air", thickness: 1 }]],
    ["between-things gravity", [{ is: "Thing", id: "a", at: [0, 3] }, { is: "Gravity", kind: "between things" }]],
    ["no gravity", [{ is: "Thing", id: "a", at: [0, 3] }, { is: "Gravity", kind: "down", strength: 0 }]],
    ["a missing surface", [{ is: "Thing", id: "a", on: "ramp" }]],
    ["nothing at all", []],
  ])("rejects %s", (_why, items) => {
    expect(world3dFor(world(items as World["items"]))).toBeNull();
  });
});
