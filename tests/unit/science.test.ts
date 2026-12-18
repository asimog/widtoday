import { describe, expect, it } from "vitest";
import { checkProgram } from "@/server/programs/check";
import { curve, TOPICS, topics, type Topic } from "@/shared/science";

const at = (name: keyof typeof topics, given: Record<string, number> = {}) => {
  const topic: Topic = topics[name];
  return topic.work({ ...Object.fromEntries(topic.given.map((each) => [each.key, each.start])), ...given });
};

it("refuses a measurement the AI wrote itself, and keeps one worked out from a slider", async () => {
  const checks = { tools: [], mayUse: async () => true, trackerFields: new Map(), hiddenWords: [] };
  const whale = (fact: string) => `root = Discovery("How big is a blue whale?", show, "It is huge.", next, [dial, big])
$years = 10
show = FactCard("living thing", "Balaenoptera musculus")
dial = Slider("How old", $years, 1, 80)
big = ${fact}
next = WhatIf("What does it eat?", @ToAssistant("What does a blue whale eat?"))`;
  const made = await checkProgram(whale('Fact("How long it can grow", "About 30 metres")'), checks, "discover");
  expect(made.problems.map((each) => each.code)).toEqual(["made-up-number"]);
  expect((await checkProgram(whale('Fact("In months", @Round($years * 12, 0))'), checks, "discover")).problems).toEqual([]);
});

describe("the formulas", () => {
  it("match known answers", () => {
    expect(at("falling time", { height: 20, gravity: 9.8 })).toBeCloseTo(2.02, 2);
    expect(at("pendulum", { length: 1, gravity: 9.81 })).toBeCloseTo(2.006, 2);
    expect(at("lever", { load: 100, near: 0.5, far: 2 })).toBe(25);
    expect(at("floating", { mass: 917, volume: 1000, water: 1.025 })).toBeCloseTo(89.5, 1); // ice in the sea
    expect(at("thunder distance", { wait: 3, warmth: 20 })).toBeCloseTo(1.03, 2);
    expect(at("circuit", { volts: 12, ohms: 6 })).toBe(2);
    expect(at("light travel", { distance: 149.6 })).toBeCloseTo(8.32, 2);
    expect(at("planet year", { distance: 1.524 })).toBeCloseTo(1.881, 2); // Mars
    expect(at("half-life", { start: 100, half: 5730, time: 11_460 })).toBe(25);
    expect(at("boiling point", { height: 0 })).toBeCloseTo(100, 5);
    expect(at("boiling point", { height: 8800 })).toBeCloseTo(71, -0.5); // Everest, about 71 °C
    expect(at("stopping distance", { speed: 50, think: 1, grip: 0.7 })).toBeCloseTo(27.9, 1);
    expect(at("heart beats", { rate: 70, hours: 24 })).toBe(100_800);
    expect(at("savings growing", { each: 100, rate: 0, years: 1 })).toBe(1200);
    expect(at("savings growing", { each: 100, rate: 12, years: 1 })).toBeCloseTo(1268.25, 2);
    expect(at("home loan", { loan: 100_000, rate: 6, years: 30 })).toBeCloseTo(599.55, 2);
    // A small airliner at landing speed holds up tens of tonnes.
    expect(at("wing lift")).toBeGreaterThan(20_000);
    expect(at("wing lift")).toBeLessThan(80_000);
  });

  it("spread to nobody when it isn't passed on, and never past everyone", () => {
    expect(at("spreading", { people: 300, met: 1, chance: 1, days: 1 })).toBe(1);
    expect(at("spreading", { people: 300, met: 30, chance: 100, days: 14 })).toBeLessThanOrEqual(300);
  });

  it.each(TOPICS)("%s gives a real number everywhere its sliders reach", (name) => {
    const topic: Topic = topics[name];
    const start = Object.fromEntries(topic.given.map((each) => [each.key, each.start]));
    for (const { key, min, max, start: begins } of topic.given) {
      expect(begins >= min && begins <= max).toBe(true);
      for (const { value } of curve(name, start, key)) expect(Number.isFinite(value) && value >= 0).toBe(true);
    }
  });
});
