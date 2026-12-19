// @vitest-environment happy-dom
import { renderToString } from "react-dom/server";
import { Renderer } from "@openuidev/react-lang";
import { afterEach, describe, expect, it, vi } from "vitest";
import { moduleLibrary } from "@/components/library";
import { basicGroups } from "@/components/basic/components";
import { REGISTRY } from "@/components/registry";
import { WEATHER_CODES, weatherOf } from "@/server/records/weather/codes";

/*
 * The weather card and the words for the WMO codes. The card gets its values from the weather tool,
 * so these tests never touch the network: they check the mapping and that a missing or strange
 * reading leaves a sentence, not a broken screen.
 */

window.matchMedia = ((query: string) => ({
  matches: query.includes("reduce"),
  media: query,
  onchange: null,
  addEventListener() {},
  removeEventListener() {},
  addListener() {},
  removeListener() {},
  dispatchEvent: () => false,
})) as typeof window.matchMedia;

if (typeof globalThis.ResizeObserver === "undefined") {
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
}

const render = (program: string) =>
  renderToString(<Renderer library={moduleLibrary("INR")} response={program} isStreaming={false} toolProvider={{}} onAction={vi.fn()} />).replaceAll("<!-- -->", "");

afterEach(() => vi.restoreAllMocks());

describe("the weather codes", () => {
  it("turns the codes a family sees into short words and Fluent emoji", () => {
    expect(weatherOf(0)).toEqual({ condition: "Clear", emoji: "☀️" });
    expect(weatherOf(2)).toEqual({ condition: "Partly cloudy", emoji: "⛅" });
    expect(weatherOf(61)).toEqual({ condition: "Light rain", emoji: "🌦️" });
    expect(weatherOf(95)).toEqual({ condition: "Thunderstorm", emoji: "⛈️" });
    expect(weatherOf(75)).toEqual({ condition: "Heavy snow", emoji: "❄️" });
  });

  it("has a word and a mark for every code, and one for a code nobody knows", () => {
    for (const [code, each] of Object.entries(WEATHER_CODES)) {
      expect(each.condition, code).toBeTruthy();
      expect(each.emoji, code).toBeTruthy();
    }
    expect(weatherOf(999)).toEqual({ condition: "Weather", emoji: "🌡️" });
    expect(weatherOf(undefined)).toEqual({ condition: "Weather", emoji: "🌡️" });
  });
});

describe("WeatherCard", () => {
  it("shows the place, today large, the high, low and wind, then the days under it", () => {
    const html = render(
      'root = Panel("Weather", [card])\ncard = WeatherCard("Pune, India", {temperature: 27, condition: "Mostly clear", emoji: "🌤️", high: 31, low: 17, wind: 7}, [{name: "Tomorrow", condition: "Cloudy", emoji: "☁️", high: 30, low: 18}, {name: "Sun 21", condition: "Light rain", emoji: "🌦️", high: 28, low: 19}])',
    );
    expect(html).toContain("Pune, India");
    expect(html).toContain("27°");
    expect(html).toContain("Mostly clear now");
    expect(html).toContain("High 31°");
    expect(html).toContain("Low 17°");
    expect(html).toContain("Wind 7 km/h");
    expect(html).toContain("Tomorrow");
    expect(html).toContain("Sun 21");
    expect(html).toContain("Cloudy");
    expect(html).toContain("30° / 18°");
    expect(html).toContain("/art/%F0%9F%8C%A4");
  });

  it("says the weather isn't set up when there is no place", () => {
    const html = render('root = Panel("Weather", [card])\ncard = WeatherCard("", null, null)');
    expect(html).toContain("set up for that place");
  });

  it("keeps the place and says there is no reading when the values are missing", () => {
    const html = render('root = Panel("Weather", [card])\ncard = WeatherCard("Goa", {temperature: "hot"}, [])');
    expect(html).toContain("Goa");
    expect(html).toContain("No weather right now.");
    expect(html).not.toContain("NaN");
  });
});

describe("the weather is registered for the AI", () => {
  it("is a domain card, offered with the weather subject and named in the prompt", () => {
    expect(REGISTRY.WeatherCard).toEqual({ tier: "domain", holds: "card" });
    const group = basicGroups.find((each) => each.name === "Weather");
    expect(group?.components).toContain("WeatherCard");
    expect(group?.notes?.join(" ")).toContain("Never write a temperature");
  });
});
