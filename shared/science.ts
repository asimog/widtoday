/**
 * Formulas for trying things out. Each one is textbook science worked out by this code. The AI picks a
 * topic by name and writes the words around it; it never writes a formula, a number or a result.
 */
export type Given = { key: string; label: string; unit: string; min: number; max: number; start: number; step: number };
export type Topic = {
  /** What the AI reads, to choose one. */
  about: string;
  given: Given[];
  result: { label: string; unit: string };
  /** In words people can read. */
  rule: string;
  work: (given: Record<string, number>) => number;
  /** Says what the number means, when a number alone isn't enough. */
  means?: (result: number, given: Record<string, number>) => string;
};

const slider = (key: string, label: string, unit: string, min: number, max: number, start: number, step = 1): Given => ({ key, label, unit, min, max, start, step });
const G = 9.81;

/** Those who don't have it, those who do and those who are done, a day at a time, until nobody has it. */
function spread({ people, met, chance, days }: Record<string, number>) {
  let [open, has, done] = [people! - 1, 1, 0];
  for (let day = 0; day < 365 && has >= 0.5; day++) {
    const fresh = Math.min(open, (met! * (chance! / 100) * has * open) / people!);
    const over = has / days!;
    open -= fresh;
    has += fresh - over;
    done += over;
  }
  return Math.round(done + has);
}

export const topics = {
  "falling time": {
    about: "how long something takes to fall, with no air",
    given: [slider("height", "How high", "m", 1, 200, 20), slider("gravity", "Gravity", "m/s²", 1, 25, 9.8, 0.1)],
    result: { label: "Time to land", unit: "seconds" },
    rule: "Time is the square root of twice the height divided by gravity.",
    work: ({ height, gravity }) => Math.sqrt((2 * height!) / gravity!),
  },
  pendulum: {
    about: "how long one swing takes, such as a playground swing or a clock",
    given: [slider("length", "Length of the rope", "m", 0.1, 10, 2, 0.1), slider("gravity", "Gravity", "m/s²", 1, 25, 9.8, 0.1)],
    result: { label: "One swing, there and back", unit: "seconds" },
    rule: "A longer rope swings more slowly. How heavy you are makes no difference. This is for small swings.",
    work: ({ length, gravity }) => 2 * Math.PI * Math.sqrt(length! / gravity!),
  },
  lever: {
    about: "lifting something heavy with a seesaw or a long bar",
    given: [slider("load", "What you lift", "kg", 1, 500, 100), slider("near", "From the load to the middle", "m", 0.1, 3, 0.5, 0.1), slider("far", "From you to the middle", "m", 0.1, 5, 2, 0.1)],
    result: { label: "You need to push down like", unit: "kg" },
    rule: "The load times its distance equals your push times your distance.",
    work: ({ load, near, far }) => (load! * near!) / far!,
  },
  floating: {
    about: "whether something floats or sinks, and why boats float",
    given: [slider("mass", "How heavy it is", "kg", 1, 2000, 300), slider("volume", "How much room it takes up", "litres", 1, 2000, 500), slider("water", "One litre of the water weighs", "kg", 0.9, 1.3, 1, 0.01)],
    result: { label: "Under the water", unit: "%" },
    rule: "It sinks until the water it pushes aside weighs the same as it does.",
    work: ({ mass, volume, water }) => Math.min(100, (mass! / (volume! * water!)) * 100),
    means: (result) => (result >= 100 ? "It sinks." : "It floats."),
  },
  "wing lift": {
    about: "how planes fly: what speed and the size of the wings do",
    given: [slider("speed", "Speed", "km/h", 20, 900, 250, 10), slider("wing", "Size of the wings", "m²", 1, 500, 120), slider("air", "One cubic metre of air weighs", "kg", 0.01, 1.3, 1.2, 0.01), slider("tilt", "Tilt of the wings", "°", 0, 12, 6)],
    result: { label: "The wings can hold up about", unit: "kg" },
    rule: "Lift grows with the wing's size, its tilt and how thick the air is, and with speed times speed.",
    // Thin-wing theory for the lift coefficient. It holds for small tilts, so the slider stops before a wing would stall.
    work: ({ speed, wing, air, tilt }) => (0.5 * air! * (speed! / 3.6) ** 2 * wing! * 2 * Math.PI * ((tilt! * Math.PI) / 180)) / G,
  },
  "thunder distance": {
    about: "how far away lightning is, from the wait before the thunder, and how fast sound travels",
    given: [slider("wait", "Between the flash and the bang", "seconds", 0, 30, 6), slider("warmth", "Air temperature", "°C", -20, 45, 20)],
    result: { label: "It struck this far away", unit: "km" },
    rule: "Light comes at once. Sound travels about a third of a kilometre each second, a little faster in warm air.",
    work: ({ wait, warmth }) => (wait! * 331.3 * Math.sqrt(1 + warmth! / 273.15)) / 1000,
  },
  circuit: {
    about: "electricity: a battery, a bulb and how hard it is for current to flow",
    given: [slider("volts", "Battery", "volts", 1, 24, 9, 0.5), slider("ohms", "Resistance", "ohms", 1, 200, 30)],
    result: { label: "Current", unit: "amps" },
    rule: "Current is voltage divided by resistance.",
    work: ({ volts, ohms }) => volts! / ohms!,
    means: (result, { volts }) => `It uses ${(result * volts!).toFixed(1)} watts.`,
  },
  "light travel": {
    about: "how long light takes inside our own solar system, as far as Neptune and no further",
    given: [slider("distance", "How far away", "million km", 0.4, 4500, 150, 0.1)],
    result: { label: "Light takes", unit: "minutes" },
    rule: "Light covers 299,792 kilometres every second.",
    work: ({ distance }) => (distance! * 1e6) / 299_792.458 / 60,
  },
  "planet year": {
    about: "how long a planet's year is, from how far it is from the Sun",
    given: [slider("distance", "How many times further from the Sun than Earth", "", 0.2, 40, 1.5, 0.1)],
    result: { label: "One year there lasts", unit: "Earth years" },
    rule: "Kepler's third law: the year times itself equals the distance times itself three times over.",
    work: ({ distance }) => distance! ** 1.5,
  },
  "half-life": {
    about: "how something fades by half again and again, such as dating old bones",
    given: [slider("start", "To begin with", "g", 1, 1000, 100), slider("half", "Time to fall by half", "years", 1, 10_000, 5730, 1), slider("time", "Time gone by", "years", 0, 50_000, 10_000, 10)],
    result: { label: "What is left", unit: "g" },
    rule: "It halves each time the half-life goes by. For the carbon in old bones that is 5,730 years.",
    work: ({ start, half, time }) => start! * 0.5 ** (time! / half!),
  },
  "boiling point": {
    about: "why water boils cooler on a mountain",
    given: [slider("height", "Height above the sea", "m", 0, 8800, 2000, 100)],
    result: { label: "Water boils at about", unit: "°C" },
    rule: "Higher up there is less air pressing down, so water boils sooner.",
    // The standard atmosphere gives the pressure, then the Clausius–Clapeyron relation gives the heat needed.
    work: ({ height }) => {
      const pressure = (1 - 2.25577e-5 * height!) ** 5.25588;
      return 1 / (1 / 373.15 - (8.314 * Math.log(pressure)) / 40_660) - 273.15;
    },
  },
  spreading: {
    about: "how a rumour or a cold spreads through a group",
    given: [slider("people", "People in all", "", 10, 2000, 300, 10), slider("met", "People each one meets in a day", "", 1, 30, 6), slider("chance", "Chance of passing it on", "%", 1, 100, 10), slider("days", "Days they keep passing it on", "", 1, 14, 4)],
    result: { label: "It reaches in the end", unit: "people" },
    rule: "Each day it passes from those who have it to those who don't yet. Once most have had it, it runs out of people.",
    work: spread,
  },
  "stopping distance": {
    about: "why speed matters on a road",
    given: [slider("speed", "Speed", "km/h", 10, 150, 50, 5), slider("think", "Time to react", "seconds", 0.2, 3, 1, 0.1), slider("grip", "Grip of the road: 0.7 is dry, 0.3 is wet", "", 0.1, 1, 0.7, 0.05)],
    result: { label: "The car stops after", unit: "m" },
    rule: "The distance covered while reacting, plus the braking distance, which grows with speed times speed.",
    work: ({ speed, think, grip }) => (speed! / 3.6) * think! + (speed! / 3.6) ** 2 / (2 * grip! * G),
  },
  "heart beats": {
    about: "how many times a heart beats, and how much blood it moves",
    given: [slider("rate", "Beats in a minute", "", 40, 200, 80), slider("hours", "For how long", "hours", 1, 24, 24)],
    result: { label: "It beats", unit: "times" },
    rule: "Beats in a minute, times the minutes. A resting grown-up's heart moves about 70 millilitres with each beat.",
    work: ({ rate, hours }) => rate! * hours! * 60,
    means: (result) => `That moves about ${Math.round(result * 0.07).toLocaleString("en")} litres.`,
  },
  "savings growing": {
    about: "how money grows with interest",
    given: [slider("each", "Put away each month", "", 100, 50_000, 5000, 100), slider("rate", "Interest in a year", "%", 0, 15, 6, 0.1), slider("years", "For how long", "years", 1, 40, 10)],
    result: { label: "It becomes", unit: "" },
    rule: "Each month's interest is added, and then it earns interest too.",
    work: ({ each, rate, years }) => {
      const [month, times] = [rate! / 1200, years! * 12];
      return month ? each! * (((1 + month) ** times - 1) / month) : each! * times;
    },
    means: (_, { each, years }) => `${Math.round(each! * years! * 12).toLocaleString("en")} of it is what was put in.`,
  },
  "home loan": {
    about: "how a loan works: what is paid each month",
    given: [slider("loan", "Borrowed", "", 100_000, 20_000_000, 3_000_000, 50_000), slider("rate", "Interest in a year", "%", 0, 20, 8.5, 0.1), slider("years", "Paid back over", "years", 1, 30, 20)],
    result: { label: "To pay each month", unit: "" },
    rule: "The same amount every month. At first most of it is interest.",
    work: ({ loan, rate, years }) => {
      const [month, times] = [rate! / 1200, years! * 12];
      return month ? (loan! * month) / (1 - (1 + month) ** -times) : loan! / times;
    },
    means: (result, { loan, years }) => `Interest adds ${Math.round(result * years! * 12 - loan!).toLocaleString("en")} in all.`,
  },
} satisfies Record<string, Topic>;

export type TopicName = keyof typeof topics;
export const TOPICS = Object.keys(topics) as [TopicName, ...TopicName[]];

/** How the result changes as one thing changes and the rest stay as they are. */
export function curve(name: TopicName, given: Record<string, number>, along: string, points = 40) {
  const topic: Topic = topics[name];
  const { min, max } = topic.given.find((each) => each.key === along)!;
  return Array.from({ length: points + 1 }, (_, index) => {
    const at = min + ((max - min) * index) / points;
    return { at, value: topic.work({ ...given, [along]: at }) };
  });
}

/** What a fact card can be about. Each kind has one trusted source. */
export const FACT_KINDS = ["element", "planet", "living thing", "country"] as const;

/** Places light comes from, each many times further than the last. Distances from Earth, rounded, and the closest for a planet. */
export type SpaceStop = { name: string; kind: "world" | "star" | "cloud" | "galaxy"; far: string; light: string; about: string; colour: string; size: number };
export const SPACE_STOPS: SpaceStop[] = [
  { name: "the Moon", kind: "world", far: "384,000 km", light: "1.3 seconds", about: "The furthest anyone has ever travelled.", colour: "#cfd1dd", size: 0.45 },
  { name: "the Sun", kind: "star", far: "150 million km", light: "8 minutes", about: "The sunlight on your hand left the Sun about 8 minutes ago.", colour: "#ffc94d", size: 1.5 },
  { name: "Jupiter", kind: "world", far: "about 590 million km", light: "about 33 minutes", about: "The biggest planet. More than a thousand Earths would fit inside it.", colour: "#d9a878", size: 1.1 },
  { name: "Neptune", kind: "world", far: "about 4.3 billion km", light: "about 4 hours", about: "The furthest planet from the Sun.", colour: "#4d7dff", size: 0.85 },
  { name: "Proxima Centauri", kind: "star", far: "4.2 light-years", light: "4.2 years", about: "The nearest star after the Sun.", colour: "#ff8a66", size: 0.7 },
  { name: "the Orion Nebula", kind: "cloud", far: "about 1,300 light-years", light: "about 1,300 years", about: "A cloud where new stars are being made.", colour: "#a678ff", size: 1.4 },
  { name: "the middle of our galaxy", kind: "galaxy", far: "about 26,000 light-years", light: "about 26,000 years", about: "Our own galaxy, the Milky Way, turns around it.", colour: "#ffcf8a", size: 3 },
  { name: "the Andromeda galaxy", kind: "galaxy", far: "about 2.5 million light-years", light: "about 2.5 million years", about: "The nearest large galaxy to ours. The light you see from it set out long before there were people.", colour: "#9db4ff", size: 3 },
];
