import { describe, expect, it } from "vitest";
import * as Sky from "astronomy-engine";
import { Lab, type Item, type Measure } from "@/shared/lab";
import { topics } from "@/shared/science";
import { LAB_EXAMPLES } from "@/agent/prompt/lab-examples";
import { checkProgram } from "@/server/programs/check";

const NOW = new Date("2027-03-01T00:00:00Z");
const run = async (items: Item[], seconds: number, pace?: number) => {
  const lab = await Lab.start({ items, pace }, NOW);
  expect(lab.wrong).toEqual([]);
  for (let at = 0; at < seconds * 30; at++) lab.run(1 / 30);
  return lab;
};
const near = (value: number | null, to: number, share: number) => {
  expect(value).not.toBeNull();
  expect(Math.abs(value! - to) / Math.abs(to)).toBeLessThan(share);
};
const swing = (kilograms: number, length: number): Item[] => [{ is: "Pin", id: "bar", at: [0, 4] }, { is: "Thing", id: "child", kilograms, size: [0.1, 0.1], at: [Math.sin(0.15) * length, 4 - Math.cos(0.15) * length] }, { is: "Join", kind: "rope", from: "bar", to: "child", length }];

describe("the simulator agrees with the textbook", () => {
  it("about falling, with no air", async () => {
    const lab = await run([{ is: "Thing", id: "stone", kilograms: 2, size: [0.2, 0.2], at: [0, 20.1] }], 3);
    near(lab.read("stone", "time to land"), topics["falling time"].work({ height: 20, gravity: 9.81 }), 0.01);
  });
  it("about swings: the rope matters and the weight doesn't", async () => {
    for (const length of [0.5, 2]) near((await run(swing(20, length), 9)).read("child", "time for one swing"), topics.pendulum.work({ length, gravity: 9.81 }), 0.01);
    expect((await run(swing(80, 2), 9)).read("child", "time for one swing")).toBeCloseTo((await run(swing(10, 2), 9)).read("child", "time for one swing")!, 3);
  });
  it("about a spring", async () => {
    const lab = await run([{ is: "Pin", id: "top", at: [0, 5] }, { is: "Thing", id: "weight", kilograms: 2, size: [0.2, 0.2], at: [0, 3] }, { is: "Join", kind: "spring", from: "top", to: "weight", length: 1.5, strength: 80 }], 8);
    near(lab.read("weight", "time for one swing"), 2 * Math.PI * Math.sqrt(2 / 80), 0.01);
  });
  it("about floating", async () => {
    // Half as heavy as the water it would push aside, so half of it is under.
    const lab = await run([{ is: "Water", level: 5 }, { is: "Thing", id: "boat", shape: "box", kilograms: 500, size: [1, 1], at: [0, 5] }], 20);
    near(lab.read("boat", "how much is under water"), topics.floating.work({ mass: 500, volume: 1000, water: 1 }), 0.03);
  });
  it("about a feather and a stone, with air and without", async () => {
    const drop = async (thickness: number) => {
      const lab = await run([{ is: "Air", thickness }, { is: "Thing", id: "feather", kilograms: 0.005, size: [0.25, 0.25], at: [0, 5] }, { is: "Thing", id: "stone", kilograms: 5, size: [0.25, 0.25], at: [2, 5] }], 12);
      return lab.read("feather", "time to land")! / lab.read("stone", "time to land")!;
    };
    expect(await drop(1)).toBeGreaterThan(2);
    expect(await drop(0)).toBeCloseTo(1, 2);
  });
  it("about planets, for a whole year, on any date", async () => {
    const names = ["Sun", "Mercury", "Venus", "Earth", "Mars", "Jupiter", "Saturn"];
    const lab = await Lab.start({ items: names.map((name) => ({ is: "RealBody", name })), pace: 1 }, NOW);
    for (let day = 0; day < 365; day++) lab.run(1);
    const [panel] = lab.panels({ forces: false, trails: false });
    const at = (id: string) => panel!.named.find((each) => each.id === id)!.at;
    for (const name of names.slice(1)) {
      const there = Sky.RotateVector(Sky.Rotation_EQJ_ECL(), Sky.HelioVector(Sky.Body[name as "Earth"], new Sky.AstroTime(NOW).AddDays(365)));
      const mine = Math.atan2(at(name)[1] - at("Sun")[1], at(name)[0] - at("Sun")[0]);
      const apart = Math.abs(((mine - Math.atan2(there.y, there.x)) * 180) / Math.PI) % 360;
      expect(Math.min(apart, 360 - apart), name).toBeLessThan(0.5);
    }
    near(lab.read("Mars", "orbit time"), topics["planet year"].work({ distance: 1.5237 }) * 365.25, 0.01);
  });
  it("about the Moon, and a Moon half as far away", async () => {
    const days = async (distance_times: number) => (await run([{ is: "RealBody", name: "Earth" }, { is: "RealBody", name: "Moon", distance_times }], 1)).read("Moon", "orbit time")!;
    near(await days(1), 27.3, 0.04);
    near((await days(0.5)) / (await days(1)), 0.5 ** 1.5, 0.01);
  });
  it("about things halving again and again", async () => {
    const lab = await run([{ is: "Amount", id: "old", looks: "🦴", start: 100, unit: "g" }, { is: "Flow", from: "old", to: "", rate: Math.LN2 / 5, how: "share" }], 10);
    near(lab.read("old", "amount"), topics["half-life"].work({ start: 100, half: 5, time: 10 }), 0.01);
  });
  it("about rabbits and foxes, which rise and fall in turn", async () => {
    const source = LAB_EXAMPLES.find((each) => each.includes('"rabbits"'))!;
    const numbers = (name: string) => source.match(new RegExp(`${name} = Flow\\(.*?, ([\\d.$a-z]+),`))![1];
    const items: Item[] = [{ is: "Amount", id: "rabbits", start: 60, unit: "animals" }, { is: "Amount", id: "foxes", start: 20, unit: "animals" }, { is: "Flow", from: "", to: "rabbits", rate: Number(numbers("born")), how: "share" }, { is: "Flow", from: "rabbits", to: "foxes", rate: 1.6, how: "meeting", makes: 0.5 }, { is: "Flow", from: "foxes", to: "", rate: Number(numbers("starve")), how: "share" }];
    const lab = await Lab.start({ items }, NOW);
    let [peaks, was, rising] = [0, 60, true];
    for (let at = 0; at < 45 * 30; at++) {
      lab.run(1 / 30);
      const now = lab.read("rabbits", "amount")!;
      if (rising && now < was - 1e-6) peaks++;
      rising = now > was;
      was = now;
    }
    expect(peaks).toBeGreaterThan(1);
    expect(was).toBeGreaterThan(1);
  });
  it("about a cold, which everyone has had in the end when it spreads easily", async () => {
    const lab = await run([{ is: "Amount", id: "well", start: 299, unit: "people" }, { is: "Amount", id: "ill", start: 1, unit: "people" }, { is: "Amount", id: "over it", start: 0, unit: "people" }, { is: "Flow", from: "well", to: "ill", rate: 0.6, how: "meeting" }, { is: "Flow", from: "ill", to: "over it", rate: 0.25, how: "share" }], 120);
    near(lab.read("over it", "amount"), topics.spreading.work({ people: 300, met: 6, chance: 10, days: 4 }), 0.06);
  });
  it("about gears, chains and axles", async () => {
    const wheels = (kind: string): Item[] => [{ is: "Wheel", id: "big", radius: 3, at: [0, 0] }, { is: "Wheel", id: "small", radius: 1, at: [4, 0] }, { is: "Link", kind, from: "big", to: "small" }, { is: "Motor", wheel: "big", turns_a_minute: 10 }];
    const lab = await run(wheels("teeth"), 1);
    expect(lab.read("small", "turns a minute")).toBeCloseTo(30);
    expect(lab.read("small", "turning strength")).toBeCloseTo(1 / 3);
    expect((await run(wheels("axle"), 1)).read("small", "turns a minute")).toBeCloseTo(10);
    const stuck = await Lab.start({ items: [...wheels("teeth"), { is: "Wheel", id: "third", radius: 1, at: [2, 3] }, { is: "Link", kind: "teeth", from: "big", to: "third" }, { is: "Link", kind: "teeth", from: "small", to: "third" }] }, NOW);
    expect(stuck.said.join()).toMatch(/stuck/);
    expect(stuck.read("big", "turns a minute")).toBe(0);
  });
  it("about bulbs in a line and side by side", async () => {
    const two = [{ is: "Bulb", id: "a", ohms: 10 }, { is: "Bulb", id: "b", ohms: 10 }];
    const bright = async (parts: Item[]) => (await run([{ is: "Circuit", volts: 10, parts }], 0.1)).read("a", "brightness")!;
    near(await bright(two), 2.5, 0.02);
    near(await bright([{ is: "SideBySide", parts: two }]), 10, 0.03);
    expect(await bright([{ is: "CircuitSwitch", id: "s", on: false }, ...two])).toBeLessThan(1e-9);
  });
  it("about ice, which stays at nothing while it melts", async () => {
    const lab = await Lab.start({ items: [{ is: "Warm", id: "ice", looks: "🧊", stuff: "ice", kilograms: 1, degrees: -10 }, { is: "Heater", warms: "ice", watts: 1000 }], pace: 1 }, NOW);
    lab.run(150);
    expect(lab.read("ice", "temperature")).toBeCloseTo(0, 1);
    // To melt it all, then warm it by ten degrees: 21 + 334 + 42 seconds at a thousand joules each.
    lab.run(21 + 334 + 41.9 - 150);
    near(lab.read("ice", "temperature"), 10, 0.03);
  });
  it("about a lens, and light through glass", async () => {
    const lab = await run([{ is: "Lamp", id: "lamp", at: [-15, 0], wide: 4, rays: 5 }, { is: "Lens", id: "lens", at: [0, 0], size: 8, focus: 12 }], 0.1);
    near(lab.read("lens", "where its light meets"), 12, 0.02);
  });
  it("about air: half the room, twice the push", async () => {
    const jar = (wide: number): Item[] => [{ is: "Jar", wide, degrees: 20 }, { is: "Gas", id: "air", how_many: 150 }];
    const lab = await run(jar(12), 12);
    await lab.change({ items: jar(6) });
    for (let at = 0; at < 600; at++) lab.run(1 / 30);
    near(lab.read("air", "pressure"), 200, 0.2);
  });
});

describe("a running world", () => {
  it("goes exactly the same way twice", async () => {
    const items: Item[] = [{ is: "Surface", id: "ramp", at: [0, 3], length: 5, tilt: -30, stuff: "ice" }, ...[1, 2, 3].map((each) => ({ is: "Thing", id: `b${each}`, kilograms: each, at: [each, 4 + each], stuff: "rubber" }))];
    const read = async () => { const lab = await run(items, 5); return [1, 2, 3].map((each) => lab.read(`b${each}`, "distance travelled" as Measure)); };
    expect(await read()).toEqual(await read());
  });
  it("takes a slid value without beginning again, and a new thing by beginning again", async () => {
    const lab = await run(swing(20, 2), 4);
    expect(await lab.change({ items: swing(40, 2.5).map((each) => (each.is === "Thing" ? { ...each, at: swing(20, 2)[1]!.at, kilograms: 40 } : each)) })).toBe("tuned");
    expect(lab.ran).toBeGreaterThan(3);
    for (let at = 0; at < 300; at++) lab.run(1 / 30);
    near(lab.read("child", "time for one swing"), topics.pendulum.work({ length: 2.5, gravity: 9.81 }), 0.02);
    expect(await lab.change({ items: [...swing(40, 2.5), { is: "Thing", id: "dog", kilograms: 9, at: [3, 1] }] })).toBe("again");
  });
  it("says what is wrong, in words the AI can put right", async () => {
    // A rope whose other end is not there yet is left out, so a world can run while it is still being written.
    const lab = await Lab.start({ items: [{ is: "Thing", id: "a", kilograms: 1, at: [0, 3] }, { is: "Join", kind: "rope", from: "roof", to: "a" }, { is: "Flow", from: "x", to: "y", rate: 1 }] }, NOW);
    expect(lab.wrong).toEqual([]);
    lab.run(1);
    expect(lab.read("a", "height")).toBeLessThan(2);
    expect((await Lab.start({ items: [{ is: "RealBody", name: "Vulcan" }, { is: "RealBody", name: "Sun" }] }, NOW)).wrong.join()).toMatch(/Vulcan/);
  });
});

describe("the examples the AI learns from", () => {
  it.each(LAB_EXAMPLES.map((source) => [/Discovery\("([^"]+)"/.exec(source)![1]!, source]))("%s", async (_, source) => {
    expect((await checkProgram(source, { tools: [], mayUse: async () => true, trackerFields: new Map(), hiddenWords: [] }, "discover")).problems).toEqual([]);
  });
});
