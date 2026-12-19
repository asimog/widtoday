// @vitest-environment happy-dom
import { act, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { Renderer } from "@openuidev/react-lang";
import { afterEach, describe, expect, it, vi } from "vitest";
import { library as makeLibrary } from "@/components/experiences/make";

/*
 * The two paper things the AI writes for Make: a diorama of standing cut-outs that folds flat, and a
 * book-shaped card that opens and turns. Both are drawn from a short spec, so an unexpected kind,
 * place or size must still make a scene and never throw.
 */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const realMatchMedia = window.matchMedia;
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

const hosts: HTMLDivElement[] = [];
const roots: Root[] = [];
afterEach(async () => {
  while (roots.length) {
    const root = roots.pop()!;
    await act(async () => root.unmount());
  }
  while (hosts.length) hosts.pop()!.remove();
  vi.restoreAllMocks();
  window.matchMedia = realMatchMedia;
});

const program = `root = Creation("Paper keepsakes", "linen", [di, book, story])
di = PaperDiorama("Nani's garden in paper", "garden", [h, t, p, surprise])
h = PaperPiece("house", "The house", "left", "large", "rose")
t = PaperPiece("tree", "Apple tree", "middle", "medium", "mint")
p = PaperPiece("person", "Nani", "right", "small", "peach")
surprise = PaperPiece("dragon", "A surprise", "nowhere", "enormous", "plaid")
book = CardBook("Eighty years of you", "Grandma", "Maya", "rose", [{headline: "Happy birthday", message: "Eighty years today.", picture: "🎂"}, {headline: "Things you taught me", message: "How to plant tomatoes."}, {headline: "This year", message: "More tea and more stories.", picture: "🫖"}])
story = PaperScroll("The day we moved", [{words: "The van came before breakfast.", emoji: "🚚"}, {words: "By afternoon the garden had a new apple tree.", emoji: "🌳"}])`;

const render = (source = program) =>
  renderToString(<Renderer library={makeLibrary} response={source} isStreaming={false} toolProvider={{}} />).replaceAll("<!-- -->", "");

async function mount(element: ReactElement) {
  const host = document.createElement("div");
  document.body.append(host);
  hosts.push(host);
  const root = createRoot(host);
  roots.push(root);
  await act(async () => root.render(element));
  return host;
}

const byText = (host: HTMLElement, selector: string, words: string) =>
  [...host.querySelectorAll<HTMLButtonElement>(selector)].find((button) => button.textContent?.trim() === words);

describe("PaperDiorama", () => {
  it("draws the scene, its title strip and its fold control on the server", () => {
    const html = render();
    expect(html).toContain("wt-diorama");
    expect(html).toContain("Nani&#x27;s garden in paper");
    expect(html).toContain("Fold it flat");
    expect(html).toContain('data-palette="garden"');
    expect(html).toContain('data-standing="true"');
    expect(html).toContain('data-kind="house"');
    expect(html).toContain('data-at="left"');
    expect(html).toContain('data-size="large"');
    expect(html).toContain("Apple tree");
  });

  it("falls back for an unknown kind, place and size", () => {
    const html = render();
    expect(html).toContain('data-kind="star"');
    expect(html).toContain('data-at="middle"');
    expect(html).toContain('data-size="medium"');
    expect(html).not.toContain('data-kind="dragon"');
    expect(html).not.toContain("enormous");
    expect(html).toContain("A surprise");
  });

  it("folds flat and stands up on a press", async () => {
    const host = await mount(<Renderer library={makeLibrary} response={program} isStreaming={false} toolProvider={{}} />);
    const stage = host.querySelector<HTMLElement>(".wt-diorama-stage")!;
    expect(stage.getAttribute("data-standing")).toBe("true");
    const fold = byText(host, ".wt-diorama-tools button", "Fold it flat")!;
    await act(async () => fold.click());
    expect(stage.getAttribute("data-standing")).toBe("false");
    expect(byText(host, ".wt-diorama-tools button", "Stand it up")).not.toBeNull();
    await act(async () => byText(host, ".wt-diorama-tools button", "Stand it up")!.click());
    expect(stage.getAttribute("data-standing")).toBe("true");
  });

  it("runs no browser-only API on the server", () => {
    const browser = vi.fn(() => {
      throw new Error("matchMedia ran while rendering on the server");
    });
    window.matchMedia = browser as unknown as typeof window.matchMedia;
    expect(() => render()).not.toThrow();
    expect(browser).not.toHaveBeenCalled();
  });
});

describe("CardBook", () => {
  it("draws a closed cover with the title and the way to open it", () => {
    const html = render();
    expect(html).toContain("wt-cardbook");
    expect(html).toContain("Eighty years of you");
    expect(html).toContain("Press to open");
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain("For Grandma");
    expect(html).toContain('data-dir="next"');
  });

  it("falls back for an unknown palette", () => {
    const html = render(`root = Creation("Palettes", "linen", [d, b])
d = PaperDiorama("Paper", "sunset", [p])
p = PaperPiece("house", null, "left", "small")
b = CardBook("Card", null, null, "plaid", [{headline: "One", message: "First"}, {headline: "Two", message: "Second"}])`);
    expect(html).toContain('data-palette="warm"');
    expect(html).toContain('data-palette="rose"');
  });

  it("opens, turns its pages with Back and Next, and closes again", async () => {
    const host = await mount(<Renderer library={makeLibrary} response={program} isStreaming={false} toolProvider={{}} />);
    const cover = host.querySelector<HTMLButtonElement>(".wt-cardbook-cover")!;
    expect(cover.getAttribute("aria-expanded")).toBe("false");
    expect(host.querySelector(".wt-cardbook-spread")).toBeNull();

    await act(async () => cover.click());
    expect(cover.getAttribute("aria-expanded")).toBe("true");
    expect(host.querySelector(".wt-cardbook-spread")?.textContent).toContain("Happy birthday");
    expect(host.querySelector(".wt-cardbook-page h3")).toBe(document.activeElement);

    const next = host.querySelector<HTMLButtonElement>('.wt-cardbook-tools [data-kind="next"]')!;
    await act(async () => next.click());
    expect(host.querySelector(".wt-cardbook-spread")?.textContent).toContain("Things you taught me");
    await act(async () => next.click());
    expect(host.querySelector(".wt-cardbook-spread")?.textContent).toContain("This year");
    await act(async () => next.click());
    expect(host.querySelector(".wt-cardbook-signature")?.textContent).toContain("With love,");
    expect(host.querySelector(".wt-cardbook-signature")?.textContent).toContain("Maya");
    expect(next.disabled).toBe(true);

    const back = host.querySelector<HTMLButtonElement>('.wt-cardbook-tools [data-kind="back"]')!;
    await act(async () => back.click());
    expect(host.querySelector(".wt-cardbook-spread")?.textContent).toContain("This year");
    await act(async () => back.click());
    expect(host.querySelector(".wt-cardbook-spread")?.textContent).toContain("Things you taught me");
    await act(async () => back.click());
    expect(host.querySelector(".wt-cardbook-spread")?.textContent).toContain("Happy birthday");
    await act(async () => back.click());
    expect(host.querySelector(".wt-cardbook-spread")).toBeNull();
    expect(cover.getAttribute("aria-expanded")).toBe("false");
    expect(host.querySelector(".wt-cardbook-tools span")?.textContent).toBe("The card is closed");
  });
});

describe("PaperScroll", () => {
  it("draws the paper stage and every scene on the server", () => {
    const html = render();
    expect(html).toContain("wt-paper-scroll");
    expect(html).toContain("The day we moved");
    expect(html).toContain("The van came before breakfast.");
    expect(html).toContain("By afternoon the garden had a new apple tree.");
    expect(html).toContain("01");
    expect(html).toContain("02");
  });
});
