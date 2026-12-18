// @vitest-environment happy-dom
import { act, useState } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import { ProgramView, type Tools } from "@/components/ProgramView";
import { Doing, type Does } from "@/components/doing";

/*
 * The runtime rules, pressed in a DOM through OpenUI's own Renderer: a screen that hasn't passed its
 * checks can't act, and what was typed stays through a change.
 */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
// The person asked for less movement, so cards arrive without animating. The test DOM can't run web animations.
window.matchMedia = ((query: string) => ({ matches: query.includes("reduce"), media: query, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false })) as typeof window.matchMedia;
const ID = "00000000-0000-4000-8000-000000000011";
let host: HTMLDivElement;
afterEach(() => host?.remove());

async function show(element: React.ReactElement) {
  host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  await act(async () => root.render(element));
  await act(async () => new Promise((done) => setTimeout(done, 50)));
  return root;
}
const wait = () => act(async () => new Promise((done) => setTimeout(done, 50)));

const saving = `root = Panel("Press me", [card])
$id = "${ID}"
tick = Mutation("toggle_item", {id: $id})
card = Card([Heading("Press anywhere on me", null, "info")], Action([@Run(tick), @ToAssistant("It was saved")]), null, "normal", "plain", "Save it")`;

describe("5. a screen that hasn't passed its checks can't act", () => {
  it.each([
    ["still arriving", { streaming: true }],
    ["changing", { changing: true }],
  ])("runs no save while it is %s, and runs it once it is checked", async (_, state) => {
    let saves = 0;
    const asked: string[] = [];
    const tools: Tools = { toggle_item: async () => ((saves += 1), { id: ID }) };
    const root = await show(<ProgramView source={saving} currency="INR" tools={tools} onAsk={(words) => asked.push(words)} {...state} />);
    host.querySelector<HTMLButtonElement>('button[aria-label="Save it"]')!.click();
    await wait();
    expect({ saves, asked }).toEqual({ saves: 0, asked: [] });
    await act(async () => root.render(<ProgramView source={saving} currency="INR" tools={tools} onAsk={(words) => asked.push(words)} />));
    host.querySelector<HTMLButtonElement>('button[aria-label="Save it"]')!.click();
    await wait();
    expect({ saves, asked }).toEqual({ saves: 1, asked: ["It was saved"] });
  });
});

describe("5. nothing at all acts while unchecked, not only saves", () => {
  it.each([["still arriving", { streaming: true }], ["changing", { changing: true }]])("sends nothing to WidToday from a screen %s", async (_, state) => {
    const asking = `root = Panel("Ask", [card])\ncard = Card([Heading("Tell me more", null, "info")], @ToAssistant("Tell me more"), null, "normal", "plain", "Ask it")`;
    const asked: string[] = [];
    const root = await show(<ProgramView source={asking} currency="INR" tools={{}} onAsk={(words) => asked.push(words)} {...state} />);
    host.querySelector<HTMLButtonElement>('button[aria-label="Ask it"]')!.click();
    await wait();
    expect(asked).toEqual([]);
    await act(async () => root.render(<ProgramView source={asking} currency="INR" tools={{}} onAsk={(words) => asked.push(words)} />));
    host.querySelector<HTMLButtonElement>('button[aria-label="Ask it"]')!.click();
    await wait();
    expect(asked).toEqual(["Tell me more"]);
  });
});

describe("13. what was typed survives a change", () => {
  it("keeps the typed words in the box when the screen is changed around it", async () => {
    const before = `root = Panel("Packing", [box, add])\n$item = ""\nbox = TextBox("What to pack", $item)\nadd = Button("Add", @ToAssistant("Add it"))`;
    const after = `${before.replace('root = Panel("Packing", [box, add])', 'root = Panel("Packing for Goa", [note, box, add])')}\nnote = Text("Sun cream first")`;
    let change: (source: string) => void = () => {};
    function Open() {
      const [source, setSource] = useState(before);
      const [values, setValues] = useState<Record<string, unknown>>();
      change = setSource;
      return <ProgramView source={source} currency="INR" tools={{}} values={values} onValues={setValues} />;
    }
    await show(<Open />);
    const box = host.querySelector<HTMLInputElement>("input")!;
    await act(async () => {
      const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
      set.call(box, "Sun hat");
      box.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => change(after));
    await wait();
    expect(host.textContent).toContain("Packing for Goa");
    expect(host.querySelector<HTMLInputElement>("input")!.value).toBe("Sun hat");
  });
});

describe("TextBox's number kind in a real screen", () => {
  it("offers a number keyboard and saves what was typed as the number's words", async () => {
    const source = `root = Panel("Reading", [box, save])\n$pages = ""\nadd = Mutation("add_tracker_entry", {tracker: "${ID}", values: {pages: $pages}})\nbox = TextBox("How many pages?", $pages, "number")\nsave = Button("Save", Action([@Run(add), @Reset($pages)]))`;
    const sent: unknown[] = [];
    await show(<ProgramView source={source} currency="INR" tools={{ add_tracker_entry: async (input) => (sent.push(input), { id: ID }) }} />);
    const box = host.querySelector<HTMLInputElement>("input")!;
    expect(box.getAttribute("inputmode")).toBe("decimal");
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(box, "12");
      box.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => [...host.querySelectorAll("button")].find((each) => each.textContent === "Save")!.click());
    await wait();
    expect(sent).toEqual([{ tracker: ID, values: { pages: "12" } }]);
    expect(host.querySelector<HTMLInputElement>("input")!.value).toBe("");
  });
});

describe("5. Doing actions and Steps are blocked while unchecked", () => {
  it.each([["still arriving", { streaming: true }], ["changing", { changing: true }]])("blocks Shelf, StartCard, FamilyFaces and Steps while %s, and allows them once checked", async (_, state) => {
    const events: string[] = [];
    let stepSaves = 0;
    const does: Does = {
      me: "me",
      open: (kind, id) => void events.push(`open:${kind}:${id}`),
      talkTo: (person) => void events.push(`talk:${person}`),
      start: (card, idea) => void events.push(`start:${card}:${idea}`),
      keep: null,
      say: () => {},
    };
    const program = `root = Panel("Do", [shelf, startCard, faces, steps])
$step = 0
saveStep = Mutation("tick_step", {id: "${ID}", step: $step})
shelf = Shelf(["Story one"], ["${ID}"], ["story"])
startCard = StartCard("story", "Begin", "Idea")
faces = FamilyFaces(["Grandpa"], ["${ID}"])
steps = Steps(["First step"], [false], $step, @Run(saveStep))`;
    const tools: Tools = { tick_step: async () => ((stepSaves += 1), { id: ID }) };
    const view = (extra: { streaming?: boolean; changing?: boolean }) => (
      <Doing value={does}>
        <ProgramView source={program} currency="INR" tools={tools} {...extra} />
      </Doing>
    );
    const root = await show(view(state));
    for (const button of host.querySelectorAll("button")) button.click();
    await wait();
    expect({ events, stepSaves }).toEqual({ events: [], stepSaves: 0 });
    await act(async () => root.render(view({})));
    for (const button of host.querySelectorAll("button")) button.click();
    await wait();
    expect(events).toEqual([`open:story:${ID}`, "start:story:Idea", `talk:${ID}`]);
    expect(stepSaves).toBe(1);
  });
});
