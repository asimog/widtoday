/**
 * Asks real questions about the world with the real AI, and says what kind of experiment came back,
 * how long it took and what had to be put right. Every program is kept in .data/labs. Open them and
 * look: a right answer can still be a dull one. Usage: npm run test:ai:lab [-- words in the questions to ask]
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { ask } from "@/agent/run";
import { testSpent } from "@/server/jobs/test-budget";
import { createHousehold, openSession, signIn } from "@/server/people";
import { connect, setConnection } from "@/server/platform/database";
import type { AskEvent } from "@/shared/programs";

const QUESTIONS = [
  "Why do things fall slower on the Moon?", "How does a spring bounce?", "What happens if a bowling ball and a tennis ball roll down the same ramp?", "Why do heavy ships float?", "How does a parachute work?", "How does a rocket take off?",
  "What if the Sun were half as heavy?", "Show me the solar system", "What if the Moon were twice as far away?", "How do Jupiter's moons move?", "How does photosynthesis work?", "How does the heart pump blood round the body?",
  "How does a cold spread in a school?", "Why do rabbits and foxes go up and down in number?", "How does a volcano erupt?", "How does a car engine work?", "How do bicycle gears work?", "Why does ice melt faster in water than in air?",
  "Why does a balloon stick to my hair?", "How does a light switch work?", "How does a magnifying glass work?", "Why is the sky full of colours in a rainbow?", "What happens when two ripples meet?", "How does a smell cross a room?", "Why does a tyre get harder when it is hot?", "What is water made of?",
  // Nothing like these is in the examples the AI is shown.
  "How do headphones cancel noise?", "Why does the sea have tides?", "How does a fridge keep food cold?", "How long does medicine stay in the body?", "Why do two kicked balls land at the same time?", "How does a clock's hour hand go slower than the minute hand?",
  "What happens to the water level when ice melts?", "Could a comet miss the Sun?", "Why does a room with a curtain stay warmer?", "How does a pinball get launched?",
];
const only = process.argv[2] ? new RegExp(process.argv[2], "i") : null;
const connection = await connect("memory://");
await connection.migrate();
setConnection(connection);
const before = testSpent();
const home = await createHousehold(connection.db, { name: "Labs", currency: "USD", timeZone: "Asia/Kolkata", people: [{ name: "Emma", role: "owner" }] });
const emma = (await openSession(connection.db, (await signIn(connection.db, home.people[0]!.id, "Test")).secret))!;
mkdirSync(".data/labs", { recursive: true });

let wrong = 0;
let second = 0;
const asked = [...QUESTIONS.entries()].filter(([, each]) => !only || only.test(each));
const queue = [...asked];
await Promise.all(
  Array.from({ length: 4 }, async () => {
    for (let next = queue.shift(); next; next = queue.shift()) {
      const [index, request] = next;
      const events: AskEvent[] = [];
      const began = Date.now();
      const made = await ask(emma, { request, card: "discover" }, { send: (event) => events.push(event) });
      const seconds = ((Date.now() - began) / 1000).toFixed(0);
      const notes = events.flatMap((event) => (event.type === "note" ? [event.message] : [])).join(" / ");
      if (notes) second++;
      const last = events.at(-1);
      const source = made?.source ?? "";
      writeFileSync(`.data/labs/${String(index).padStart(2, "0")}.txt`, source || JSON.stringify(last));
      const kinds = [...new Set(source.match(/\b(?:World|Compare|Molecule|FactCard|SpaceScale|TryFormula|Thing|RealBody|Amount|Wheel|Warm|Circuit|Lamp|Ripples|Jar)(?=\()/g) ?? [])].join(" ");
      const ok = Boolean(source);
      if (!ok) wrong++;
      console.log(`${ok ? "ok   " : "WRONG"} ${String(index).padStart(2, "0")} ${request} (${seconds} s) ${kinds}`);
      if (notes) console.log(`        put right: ${notes.slice(0, 500)}`);
      if (last?.type === "failed") console.log(`        ${last.message} ${last.details.join(" ").slice(0, 500)}`);
    }
  }),
);
console.log(`\n${asked.length - wrong} of ${asked.length} worked, ${second} needed putting right, $${(testSpent() - before).toFixed(3)}`);
process.exit(wrong ? 1 : 0);
