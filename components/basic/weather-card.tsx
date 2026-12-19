"use client";

import { defineComponent } from "@openuidev/react-lang";
import { z } from "zod/v4";
import { listOf, shown } from "@/components/kit";

/*
 * The weather in one place: today large, then the next few days. Every value comes from the weather
 * tool, from Open-Meteo. The card writes nothing itself: a missing or strange value is simply left
 * out, and with no place it says the weather isn't set up rather than showing an empty box.
 * Saved screens store props by position, so any new prop goes at the end.
 */

/** Every field is named for the AI, but none is required and none is refused: a strange reading still draws. */
const nowShape = z
  .object({
    temperature: z.unknown().optional(),
    condition: z.unknown().optional(),
    emoji: z.unknown().optional(),
    high: z.unknown().optional(),
    low: z.unknown().optional(),
    wind: z.unknown().optional(),
  })
  .passthrough();
const dayShape = z
  .object({
    name: z.unknown().optional(),
    condition: z.unknown().optional(),
    emoji: z.unknown().optional(),
    high: z.unknown().optional(),
    low: z.unknown().optional(),
  })
  .passthrough();

const number = (value: unknown) => {
  const found = typeof value === "number" ? value : typeof value === "string" && value.trim() ? Number(value) : Number.NaN;
  return Number.isFinite(found) ? Math.round(found) : null;
};
const word = (value: unknown) => shown(value).trim();
const degrees = (value: number | null) => (value === null ? "" : `${value}°`);

function Emoji({ emoji }: { emoji: string }) {
  if (!emoji) return null;
  return (
    <span className="wt-weather-emoji" aria-hidden>
      {/* eslint-disable-next-line @next/next/no-img-element -- Our own Fluent drawing, the same for everyone. */}
      <img src={`/art/${encodeURIComponent(emoji)}`} alt="" draggable={false} />
    </span>
  );
}

export const WeatherCard = defineComponent({
  name: "WeatherCard",
  description:
    "The weather in one place: the place, today's temperature, condition and emoji, the high, low and wind, then three or four days under it. Give it the weather tool's own answer: WeatherCard(data.place, data.now, data.rows).",
  props: z.object({
    place: z.string().describe("the place, from the weather tool"),
    now: nowShape.nullish().describe("the weather tool's now: temperature, condition, emoji, high, low and wind"),
    days: z.array(dayShape).nullish().describe("the weather tool's rows: name, condition, emoji, high and low"),
  }),
  component: function WeatherCardView({ props }) {
    const place = word(props.place);
    const reading = props.now && typeof props.now === "object" && !Array.isArray(props.now) ? props.now : null;

    if (!place) {
      return (
        <article className="wt-card wt-weather-card" data-kind="weather" data-empty="true">
          <p className="wt-text">Weather isn&apos;t set up for that place.</p>
        </article>
      );
    }

    const temperature = number(reading?.temperature);
    const high = number(reading?.high);
    const low = number(reading?.low);
    const wind = number(reading?.wind);
    const condition = word(reading?.condition);
    const emoji = word(reading?.emoji);
    const facts = [high !== null && `High ${degrees(high)}`, low !== null && `Low ${degrees(low)}`, wind !== null && `Wind ${wind} km/h`].filter(Boolean);

    const days = listOf(props.days)
      .flatMap((each) => {
        if (!each || typeof each !== "object" || Array.isArray(each)) return [];
        const row = each as Record<string, unknown>;
        const name = word(row.name);
        const dayHigh = number(row.high);
        const dayLow = number(row.low);
        if (!name && dayHigh === null && dayLow === null) return [];
        return [{ name, condition: word(row.condition), emoji: word(row.emoji), high: dayHigh, low: dayLow }];
      })
      .slice(0, 4);

    return (
      <article className="wt-card wt-weather-card" data-kind="weather">
        <header className="wt-weather-head">
          <i aria-hidden>{emoji ? <Emoji emoji={emoji} /> : null}</i>
          <div>
            <strong>{place}</strong>
            {condition && <small>{condition} now</small>}
          </div>
        </header>
        {temperature !== null ? (
          <p className="wt-weather-now">
            <b>{degrees(temperature)}</b>
            {facts.length > 0 && <span>{facts.join(" · ")}</span>}
          </p>
        ) : (
          <p className="wt-text">No weather right now.</p>
        )}
        {days.length > 0 && (
          <ul className="wt-weather-days">
            {days.map((day, index) => (
              <li key={`${day.name}:${index}`}>
                <span>{day.name || "A day"}</span>
                <span className="wt-weather-day">
                  <Emoji emoji={day.emoji} />
                  {day.condition}
                </span>
                <b>
                  {degrees(day.high)}
                  {day.high !== null && day.low !== null ? " / " : ""}
                  {degrees(day.low)}
                </b>
              </li>
            ))}
          </ul>
        )}
      </article>
    );
  },
});
