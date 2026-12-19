import { z } from "zod/v4";
import { guarded } from "@/server/permissions/guard";
import { NotValid } from "@/server/permissions/refusals";
import { LookupFailed } from "@/server/platform/search";
import { weatherOf } from "./codes";

/**
 * The weather for one place, from Open-Meteo. It is free and needs no key, and nothing about the
 * family is sent: only the name of the place, which the request gives. There is no device location.
 *
 * A place is remembered for a day and its weather for fifteen minutes, so asking again on the same
 * screen costs nothing. Nothing is written to the database.
 */

const SEARCH = "https://geocoding-api.open-meteo.com/v1/search";
const FORECAST = "https://api.open-meteo.com/v1/forecast";
const SERVICE = "The weather service";
const PLACE_MINUTES = 24 * 60;
const WEATHER_MINUTES = 15;

export type Weather = {
  place: string;
  now: { temperature: number; condition: string; emoji: string; high: number; low: number; wind: number };
  rows: { name: string; condition: string; emoji: string; high: number; low: number }[];
};

const found = z.object({
  results: z
    .array(
      z.object({
        name: z.string(),
        latitude: z.number(),
        longitude: z.number(),
        country: z.string().optional(),
        admin1: z.string().optional(),
        timezone: z.string().optional(),
      }),
    )
    .optional(),
});
const forecast = z.object({
  current: z
    .object({
      temperature_2m: z.number(),
      weather_code: z.number(),
      wind_speed_10m: z.number().optional(),
    })
    .optional(),
  daily: z.object({
    time: z.array(z.string()),
    weather_code: z.array(z.number()),
    temperature_2m_max: z.array(z.number()),
    temperature_2m_min: z.array(z.number()),
  }),
});

type Place = { name: string; latitude: number; longitude: number; timezone: string };
type Found = { at: number; place: Place | null };
type Kept = { at: number; weather: Weather };

const places = new Map<string, Found>();
const weather = new Map<string, Kept>();

/** A small map is enough for one household; if it grows, the oldest half goes. */
function keep<T>(map: Map<string, T>, key: string, value: T, most = 200) {
  if (map.size >= most) for (const old of [...map.keys()].slice(0, Math.ceil(most / 2))) map.delete(old);
  map.set(key, value);
}

async function read<T>(address: string, shape: z.ZodType<T>): Promise<T> {
  let response: Response;
  try {
    response = await fetch(address, { signal: AbortSignal.timeout(12_000), headers: { accept: "application/json" } });
  } catch {
    throw new LookupFailed(SERVICE, undefined);
  }
  if (!response.ok) throw new LookupFailed(SERVICE, response.status, Object.fromEntries(response.headers));
  const parsed = shape.safeParse(await response.json().catch(() => null));
  if (!parsed.success) throw new LookupFailed(SERVICE, undefined);
  return parsed.data;
}

async function placeOf(name: string): Promise<Place | null> {
  const key = name.trim().toLowerCase();
  const kept = places.get(key);
  if (kept && Date.now() - kept.at < PLACE_MINUTES * 60_000) return kept.place;

  const url = `${SEARCH}?${new URLSearchParams({ name, count: "1", language: "en", format: "json" })}`;
  const answer = await read(url, found);
  const first = answer.results?.[0];
  const place = first
    ? {
        // "Pune, Maharashtra, India", without repeating a state that is the place's own name.
        name: [first.name, first.admin1, first.country].filter((each, index, all) => each && all.indexOf(each) === index).join(", "),
        latitude: first.latitude,
        longitude: first.longitude,
        timezone: first.timezone ?? "UTC",
      }
    : null;
  keep(places, key, { at: Date.now(), place });
  return place;
}

const whole = (value: number) => Math.round(value);

/** "Tomorrow", then "Sun 21" and the days after. The place's own timezone keeps the day right. */
function dayName(time: string, timezone: string, index: number) {
  if (index === 1) return "Tomorrow";
  const day = new Date(`${time}T12:00:00Z`);
  // Built from the parts, so "Mon 21" keeps its order whatever the computer's own language does.
  const parts = (zone: string) =>
    new Intl.DateTimeFormat("en-US", { weekday: "short", day: "numeric", timeZone: zone }).formatToParts(day);
  try {
    const found = parts(timezone);
    return `${found.find((each) => each.type === "weekday")?.value ?? ""} ${found.find((each) => each.type === "day")?.value ?? ""}`.trim();
  } catch {
    const found = parts("UTC");
    return `${found.find((each) => each.type === "weekday")?.value ?? ""} ${found.find((each) => each.type === "day")?.value ?? ""}`.trim();
  }
}

async function weatherAt(place: Place): Promise<Weather> {
  const url = `${FORECAST}?${new URLSearchParams({
    latitude: String(place.latitude),
    longitude: String(place.longitude),
    current: "temperature_2m,weather_code,wind_speed_10m",
    daily: "weather_code,temperature_2m_max,temperature_2m_min",
    timezone: "auto",
    forecast_days: "5",
  })}`;
  const answer = await read(url, forecast);
  const { current, daily } = answer;
  if (!current) throw new LookupFailed(SERVICE, undefined);

  // What it is doing now comes from `current`; today's high and low from the first daily entry.
  const right = weatherOf(current.weather_code);
  const high = whole(daily.temperature_2m_max[0] ?? current.temperature_2m);
  const low = whole(daily.temperature_2m_min[0] ?? current.temperature_2m);
  const now = {
    temperature: whole(current.temperature_2m),
    condition: right.condition,
    emoji: right.emoji,
    high,
    low,
    wind: whole(current.wind_speed_10m ?? 0),
  };

  const days = Math.min(daily.time.length, daily.weather_code.length, daily.temperature_2m_max.length, daily.temperature_2m_min.length);
  const rows: Weather["rows"] = [];
  for (let index = 1; index < days && index <= 4; index++) {
    const code = weatherOf(daily.weather_code[index]);
    rows.push({
      name: dayName(daily.time[index]!, place.timezone, index),
      condition: code.condition,
      emoji: code.emoji,
      high: whole(daily.temperature_2m_max[index]!),
      low: whole(daily.temperature_2m_min[index]!),
    });
  }
  return { place: place.name, now, rows };
}

/** The weather now and for the next few days. Only a place named in the request is used. */
export async function weatherFor(given: string): Promise<Weather> {
  const name = given.trim().replace(/\s+/g, " ");
  if (!name) throw new NotValid("Say which place to look at the weather for.");
  if (name.length > 80) throw new NotValid("That place name is too long. Try a shorter one.");

  const key = name.toLowerCase();
  const kept = weather.get(key);
  if (kept && Date.now() - kept.at < WEATHER_MINUTES * 60_000) return kept.weather;

  const place = await placeOf(name);
  if (!place) throw new NotValid(`No place called "${name}" was found. Try a nearby town or city.`);
  const answer = await weatherAt(place);
  keep(weather, key, { at: Date.now(), weather: answer });
  return answer;
}

export const weatherIn = guarded(
  { name: "see_weather", feature: "weather", kind: "read" },
  async (_context, input: { place: string }) => weatherFor(input.place),
);
