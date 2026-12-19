import { z } from "zod/v4";
import { defineTool } from "./define";

/**
 * The weather for a place named in the request. There is no device location: the place is always
 * explicit. The answer is one object, not rows, because a screen shows one place at a time.
 */

const reading = z.object({
  name: z.string(),
  condition: z.string(),
  emoji: z.string(),
  high: z.number(),
  low: z.number(),
});

export const weatherTool = defineTool({
  name: "weather",
  description:
    "The weather now and for the next few days in a place the request names. Load it once with Query and show " +
    "WeatherCard. It is a real forecast, so never write a temperature or a condition yourself.",
  feature: "weather",
  kind: "read",
  usedBy: "screen",
  input: z.object({
    place: z.string().min(1).max(80).describe("a town or city, such as Pune. Never where the device is"),
  }),
  output: z.object({
    place: z.string(),
    now: z.object({
      temperature: z.number(),
      condition: z.string(),
      emoji: z.string(),
      high: z.number(),
      low: z.number(),
      wind: z.number(),
    }),
    rows: z.array(reading),
  }),
});
