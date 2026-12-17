"use client";

import { defineComponent } from "@openuidev/react-lang";
import { z } from "zod/v4";
import { CLEARS } from "@/shared/lab/waves";
import { HEAT_STUFFS } from "@/shared/lab/warmth";
import { STUFFS } from "@/shared/lab/motion";
import { REAL_BODIES } from "@/shared/lab/space";

/*
 * What can be in a world of the simulator, and the laws that act there. They draw nothing: the world
 * reads them and the simulator works out everything that happens. Saved programs store values by
 * position, so never reorder or remove a prop.
 */
const nothing = () => null;
const at = (about = "[across, up] in metres") => z.array(z.number()).min(2).max(3).describe(about);
const id = z.string().max(24).describe("its name, as people would say it");
const emoji = z.string().describe('one emoji it is drawn as, such as "🍎"');
const part = <Shape extends z.ZodRawShape>(name: string, description: string, shape: Shape) => defineComponent({ name, description, props: z.object(shape), component: nothing });

/* ---------- things that move ---------- */
export const Thing = part("Thing", "Something that can move. The ground is always there, at height 0. With Gravity(\"between things\") it is in space instead: `at` is in million km, `moving` in km each second.", {
  id, looks: emoji, kilograms: z.number().min(0), at: at("where its middle starts: [across, up] in metres"), moving: at("how fast it starts: [across, up] in metres each second").optional(),
  stuff: z.enum(STUFFS).optional().describe("decides grip and bounce: rubber bounces, ice slides, clay does neither"),
  size: at("[wide, high] in metres. Leave out for one that suits its weight").optional(), shape: z.enum(["ball", "box"]).optional(), charge: z.number().min(-100).max(100).optional().describe("static electricity, in microcoulombs. Alike push apart, unlike pull together"),
  on: z.string().optional().describe("the Surface it starts resting on. Then `at` isn't used"), along: z.number().min(0).optional().describe("metres from that Surface's left end. Left out, it starts at the top"),
});
export const Surface = part("Surface", "A fixed plank, ramp, table or floor.", { id, at: at("its left end: [across, up] in metres"), length: z.number().min(0.1), tilt: z.number().min(-90).max(90).optional().describe("degrees. Above 0 climbs to the right, below 0 goes down to the right"), stuff: z.enum(STUFFS).optional() });
export const Pin = part("Pin", "A fixed point to hang something from.", { id, at: at() });
export const Join = part("Join", "Holds two things together. A Pin, a rope and a Thing make a swing.", { kind: z.enum(["rope", "rod", "spring"]), from: z.string().describe("a Pin, a Surface or a Thing"), to: z.string().describe("the Thing that hangs or moves"), length: z.number().min(0.05).optional().describe("metres"), strength: z.number().min(0.1).optional().describe("for a spring, newtons for each metre it is stretched: 20 is soft, 500 is stiff") });
export const Push = part("Push", "A steady push, such as a rocket, wind or a hand.", { thing: z.string(), by: at("[across, up] in newtons. Holding up 1 kg on Earth takes 9.8"), seconds: z.number().optional().describe("how long it lasts. Leave out for always") });
export const Gravity = part("Gravity", "How hard things are pulled. Leave it out for Earth.", { kind: z.enum(["down", "between things"]).describe("between things is for planets and moons, where everything pulls on everything"), strength: z.number().min(0).max(300).optional().describe("for down: Earth 9.8, Moon 1.6, Mars 3.7, Jupiter 24.8, none 0") });
export const Air = part("Air", "Air that slows things down. Without it there is none, as on the Moon.", { thickness: z.number().min(0).max(100).describe("0 none, 1 on Earth, 65 on Venus") });
export const Water = part("Water", "Water to float or sink in, from the ground up to its level. A box 1 metre each way floats half under when it weighs 500 kg, and sinks above 1000 kg. Give what floats a size and a true weight.", { level: z.number().min(0).describe("metres deep") });
export const RealBody = part("RealBody", "The real Sun, a planet or a moon, where it truly is today, moving as it truly does. Never write its weight or distance.", { name: z.enum(REAL_BODIES), weight_times: z.number().min(0).max(1000).optional().describe("1 is real, 2 twice as heavy, 0 as if it weren't there"), distance_times: z.number().min(0.01).max(20).optional().describe("1 is real, 0.5 half as far from what it circles") });

/* ---------- amounts that flow ---------- */
export const Amount = part("Amount", "How much there is of something: sugar in a leaf, blood, people with a cold, rabbits, money.", { id, looks: emoji, start: z.number().min(0), unit: z.string().max(16).optional().describe("the same word for those that are counted together"), most: z.number().optional().describe("as much as it can hold") });
export const Flow = part("Flow", "Moves some of one Amount into another, all the time.", {
  from: z.string().describe("an Amount, or \"\" for from outside"), to: z.string().describe("an Amount, or \"\" for away"), rate: z.number().min(0),
  how: z.enum(["steady", "share", "meeting"]).optional().describe("steady: `rate` each second. share: that part of `from` each second, such as 0.1. meeting: when the two meet, as a cold spreads or foxes catch rabbits"),
  needs: z.array(z.string()).max(4).optional().describe("Amounts it can't go without, such as sunlight. With half as much it goes half as fast"), makes: z.number().optional().describe("how much arrives for each one that leaves. 1 when left out"),
});

/* ---------- wheels ---------- */
export const Wheel = part("Wheel", "A gear, a pulley, a bicycle wheel. Its speed is worked out from what turns it, so never say it.", { id, radius: z.number().min(0.05), at: at("[across, up]. Wheels whose teeth touch are moved together by themselves") });
export const Link = part("Link", "How one Wheel turns another: teeth opposite ways, chain the same way, axle at the same speed.", { kind: z.enum(["teeth", "chain", "axle"]), from: z.string(), to: z.string() });
export const Motor = part("Motor", "What turns the first Wheel: an engine, feet on pedals, falling water.", { wheel: z.string(), turns_a_minute: z.number().min(-10000).max(10000) });
export const Crank = part("Crank", "Joins a Wheel to a piston that goes up and down, as in an engine or a steam train.", { id, wheel: z.string(), reach: z.number().optional().describe("how far from the Wheel's middle the rod is fixed"), rod: z.number().optional() });

/* ---------- heat ---------- */
export const Warm = part("Warm", "Something with a temperature.", { id, looks: emoji, stuff: z.enum(HEAT_STUFFS), kilograms: z.number().min(0.001), degrees: z.number().min(-270).max(3000).describe("°C to begin with") });
export const Touch = part("Touch", "Lets heat go between two Warm things.", { from: z.string(), to: z.string(), through: z.enum(HEAT_STUFFS).optional().describe("what is between them, such as wool round a cup") });
export const Heater = part("Heater", "A flame, the Sun or a hob, warming one thing.", { warms: z.string(), watts: z.number().min(0).max(1e6).describe("a candle 80, a kettle 2000") });
export const HeatPump = part("HeatPump", "Carries heat from one Warm thing to another, even from cold to hot, as in a fridge or an air conditioner.", { from: z.string(), to: z.string(), watts: z.number().min(0).max(1e6).describe("a fridge 100") });
export const Room = part("Room", "The air all round, which everything slowly becomes as warm as.", { degrees: z.number().min(-270).max(1000) });

/* ---------- electricity ---------- */
export const Bulb = part("Bulb", "A light bulb.", { id, ohms: z.number().min(0.1).describe("how hard it is for current to get through: 10 is usual") });
export const Resistor = part("Resistor", "Anything else that current goes through, such as a motor or a toaster.", { id, ohms: z.number().min(0.1) });
export const CircuitSwitch = part("CircuitSwitch", "Lets current through or stops it.", { id, on: z.boolean() });
const simple = [Bulb.ref, Resistor.ref, CircuitSwitch.ref] as const;
export const InLine = part("InLine", "Parts one after another, so all the current goes through each.", { parts: z.array(z.union([...simple])).min(1).max(6) });
export const SideBySide = part("SideBySide", "Parts next to each other, so each has a way of its own.", { parts: z.array(z.union([...simple, InLine.ref])).min(2).max(5) });
export const Circuit = part("Circuit", "A battery and what is joined to it. The wires join up by themselves.", { volts: z.number().min(0).max(1000), parts: z.array(z.union([...simple, InLine.ref, SideBySide.ref])).min(1).max(6).describe("one after another") });

/* ---------- light, ripples and air ---------- */
const cm = "[across, up] in centimetres";
export const Lamp = part("Lamp", "Where light comes from. White light through Clear glass splits into a rainbow when there are 1 to 3 rays.", { id, at: at(cm), tilt: z.number().optional().describe("degrees. 0 shines to the right"), rays: z.number().min(1).max(15).optional(), wide: z.number().min(0).optional().describe("how wide the beam is, in centimetres"), kind: z.enum(["beam", "all ways"]).optional(), colour: z.string().optional().describe('"white", or a colour such as #ff3b30') });
export const Lens = part("Lens", "A glass lens, as in an eye, a camera or a magnifying glass.", { id, at: at(cm), size: z.number().min(0.5), focus: z.number().describe("centimetres to where straight light meets. Below 0 spreads it out instead") });
export const Mirror = part("Mirror", "A flat mirror.", { id, at: at(cm), size: z.number().min(0.5), tilt: z.number().optional().describe("degrees. 0 stands upright") });
export const Clear = part("Clear", "Something see-through that bends light.", { id, shape: z.enum(["prism", "block", "drop"]), at: at(cm), size: z.number().min(0.5), stuff: z.enum(CLEARS).optional(), tilt: z.number().optional() });
export const Ripples = part("Ripples", "A pool of water, or sound seen from above, 120 cm across and 90 up.", { speed: z.number().describe("centimetres each second: 30 for water") });
export const Tapper = part("Tapper", "Makes ripples from one spot.", { id, at: at("[across 0 to 120, up 0 to 90]"), times_a_second: z.number().min(0.05).max(50), how_hard: z.number().min(0).max(3).optional() });
export const Gap = part("Gap", "A wall across the pool with one gap or two.", { across: z.number().describe("10 to 110"), wide: z.number().describe("how wide each gap is, such as 4"), how_many: z.number().optional().describe("1 or 2"), apart: z.number().optional().describe("between the two gaps") });
export const Jar = part("Jar", "A closed box of air.", { wide: z.number().describe("2 to 30. 10 is usual"), degrees: z.number().describe("°C") });
export const Gas = part("Gas", "Many tiny pieces of one gas in the Jar.", { id, how_many: z.number().describe("up to 200 in all"), weight: z.number().optional().describe("how heavy each piece is beside the others"), begins: z.enum(["left", "right", "everywhere"]).optional() });

export const worldParts = [
  Thing, Surface, Pin, Join, Push, Gravity, Air, Water, RealBody, Amount, Flow, Wheel, Link, Motor, Crank, Warm, Touch, Heater, Room, Circuit, InLine, SideBySide, Bulb, Resistor, CircuitSwitch, Lamp, Lens, Mirror, Clear, Ripples, Tapper, Gap, Jar, Gas, HeatPump,
];
/** What a World itself may hold. Bulbs and the like go inside a Circuit. */
export const inWorld = [
  Thing.ref, Surface.ref, Pin.ref, Join.ref, Push.ref, Gravity.ref, Air.ref, Water.ref, RealBody.ref, Amount.ref, Flow.ref, Wheel.ref, Link.ref, Motor.ref, Crank.ref, Warm.ref, Touch.ref, Heater.ref, Room.ref, Circuit.ref, Lamp.ref, Lens.ref, Mirror.ref, Clear.ref, Ripples.ref, Tapper.ref,
  Gap.ref, Jar.ref, Gas.ref, HeatPump.ref,
] as const;
