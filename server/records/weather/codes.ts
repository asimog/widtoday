/**
 * WMO weather codes, as Open-Meteo gives them, turned into a short word and a Fluent emoji. The
 * pages that explain the numbers are on open-meteo.com; these are only the words a family reads.
 */
const CODES: Record<number, { condition: string; emoji: string }> = {
  0: { condition: "Clear", emoji: "☀️" },
  1: { condition: "Mostly clear", emoji: "🌤️" },
  2: { condition: "Partly cloudy", emoji: "⛅" },
  3: { condition: "Cloudy", emoji: "☁️" },
  45: { condition: "Fog", emoji: "🌫️" },
  48: { condition: "Freezing fog", emoji: "🌫️" },
  51: { condition: "Light drizzle", emoji: "🌦️" },
  53: { condition: "Drizzle", emoji: "🌦️" },
  55: { condition: "Heavy drizzle", emoji: "🌦️" },
  56: { condition: "Freezing drizzle", emoji: "🌧️" },
  57: { condition: "Heavy freezing drizzle", emoji: "🌧️" },
  61: { condition: "Light rain", emoji: "🌦️" },
  63: { condition: "Rain", emoji: "🌧️" },
  65: { condition: "Heavy rain", emoji: "🌧️" },
  66: { condition: "Freezing rain", emoji: "🌧️" },
  67: { condition: "Heavy freezing rain", emoji: "🌧️" },
  71: { condition: "Light snow", emoji: "🌨️" },
  73: { condition: "Snow", emoji: "🌨️" },
  75: { condition: "Heavy snow", emoji: "❄️" },
  77: { condition: "Snow grains", emoji: "🌨️" },
  80: { condition: "Light showers", emoji: "🌦️" },
  81: { condition: "Showers", emoji: "🌧️" },
  82: { condition: "Heavy showers", emoji: "⛈️" },
  85: { condition: "Snow showers", emoji: "🌨️" },
  86: { condition: "Heavy snow showers", emoji: "🌨️" },
  95: { condition: "Thunderstorm", emoji: "⛈️" },
  96: { condition: "Thunderstorm with hail", emoji: "⛈️" },
  99: { condition: "Heavy thunderstorm with hail", emoji: "⛈️" },
};

/** A code we don't know still gets a word and a mark, never an empty space. */
const UNKNOWN = { condition: "Weather", emoji: "🌡️" };

export function weatherOf(code: number | null | undefined) {
  return (code !== null && code !== undefined && CODES[code]) || UNKNOWN;
}

export const WEATHER_CODES = CODES;
