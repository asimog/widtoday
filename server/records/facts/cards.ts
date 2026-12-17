import { z } from "zod/v4";
import { getFact } from "./fetch";
import type { FactSource } from "./index";

/** A short table about one thing. Every number comes from the source named with it. */
const number = (value: number, digits = 0) => value.toLocaleString("en", { maximumFractionDigits: digits });
const rows = (given: [string, string | number | null | undefined | false][]) => given.flatMap(([label, value]) => (value ? [{ label, value: String(value) }] : []));

/** Loads a whole table once. A failure isn't kept, so the next person can try again. */
function once<T>(load: () => Promise<T>) {
  let kept: Promise<T> | null = null;
  return () => {
    kept ??= load().catch((error) => {
      kept = null;
      throw error;
    });
    return kept;
  };
}

const table = z.object({ Table: z.object({ Columns: z.object({ Column: z.array(z.string()) }), Row: z.array(z.object({ Cell: z.array(z.string()) })) }) });
const elements = once(async () => {
  const found = await getFact("PubChem", "https://pubchem.ncbi.nlm.nih.gov/rest/pug/periodictable/JSON", table);
  return found?.Table.Row.map(({ Cell }) => Object.fromEntries(Cell.map((each, index) => [found.Table.Columns.Column[index]!, each])) as Record<string, string>) ?? [];
});
const celsius = (kelvin: string | undefined) => (kelvin ? `${number(Number(kelvin) - 273.15)} °C` : null);
/** British spellings of names the source writes the American way. */
const SPELLED: Record<string, string> = { aluminium: "aluminum", caesium: "cesium", sulphur: "sulfur" };

const element: FactSource = {
  kind: "element",
  source: "PubChem",
  fetch: async (name) => {
    const wanted = SPELLED[name] ?? name;
    const found = (await elements()).find((each) => each.Name?.toLowerCase() === wanted || each.Symbol?.toLowerCase() === wanted);
    if (!found) return null;
    return {
      page: `https://pubchem.ncbi.nlm.nih.gov/element/${encodeURIComponent(found.Name!)}`,
      value: {
        title: `${found.Name} (${found.Symbol})`,
        rows: rows([
          ["Place in the table", found.AtomicNumber],
          ["At room temperature", found.StandardState],
          ["Family", found.GroupBlock],
          ["Melts at", celsius(found.MeltingPoint)],
          ["Boils at", celsius(found.BoilingPoint)],
          ["One cubic centimetre weighs", found.Density && `${number(Number(found.Density), 4)} g`],
          // The source says "Ancient" even for some found much later, so only a year is shown.
          ["Discovered", /^\d{4}$/.test(found.YearDiscovered ?? "") && found.YearDiscovered],
        ]),
      },
    };
  },
};

/** From NASA's Planetary Fact Sheet: km across, gravity, hours from noon to noon, days in a year, million km from the Sun, average °C. */
const PLANETS: Record<string, [number, number, number, number, number, number]> = {
  Mercury: [4879, 3.7, 4222.6, 88, 57.9, 167],
  Venus: [12_104, 8.9, 2802, 224.7, 108.2, 464],
  Earth: [12_756, 9.8, 24, 365.2, 149.6, 15],
  Mars: [6792, 3.7, 24.7, 687, 228, -65],
  Jupiter: [142_984, 23.1, 9.9, 4331, 778.5, -110],
  Saturn: [120_536, 9, 10.7, 10_747, 1432, -140],
  Uranus: [51_118, 8.7, 17.2, 30_589, 2867, -195],
  Neptune: [49_528, 11, 16.1, 59_800, 4515, -200],
};

const planet: FactSource = {
  kind: "planet",
  source: "NASA",
  fetch: async (name) => {
    const title = Object.keys(PLANETS).find((each) => each.toLowerCase() === name);
    if (!title) return null;
    const [across, gravity, day, year, far, warmth] = PLANETS[title]!;
    return {
      page: "https://nssdc.gsfc.nasa.gov/planetary/factsheet/",
      value: {
        title,
        rows: rows([
          ["Across", `${number(across)} km`],
          ["Gravity", `${gravity} m/s²`],
          ["From one noon to the next", day > 48 ? `${number(day / 24, 1)} Earth days` : `${day} hours`],
          ["One year", year > 800 ? `${number(year / 365.25, 1)} Earth years` : `${year} Earth days`],
          ["From the Sun", `${number(far, 1)} million km`],
          ["Usually about", `${number(warmth)} °C`],
        ]),
      },
    };
  },
};

const match = z.object({ usageKey: z.number().optional(), matchType: z.string() });
const species = z.object({
  canonicalName: z.string().optional(),
  kingdom: z.string().optional(),
  class: z.string().optional(),
  order: z.string().optional(),
  family: z.string().optional(),
  vernacularName: z.string().optional(),
});
const CLASSES: Record<string, string> = {
  Mammalia: "Mammal", Aves: "Bird", Amphibia: "Amphibian", Insecta: "Insect", Squamata: "Lizard or snake", Testudines: "Turtle or tortoise", Crocodylia: "Crocodile or alligator", Elasmobranchii: "Shark or ray",
};
const KINGDOMS: Record<string, string> = { Plantae: "Plant", Fungi: "Fungus", Animalia: "Animal" };

const living: FactSource = {
  kind: "living thing",
  source: "GBIF, the Global Biodiversity Information Facility",
  fetch: async (name) => {
    const found = await getFact("GBIF", `https://api.gbif.org/v1/species/match?strict=true&name=${encodeURIComponent(name)}`, match);
    if (!found?.usageKey || found.matchType === "NONE") return null;
    const about = await getFact("GBIF", `https://api.gbif.org/v1/species/${found.usageKey}`, species);
    if (!about?.canonicalName) return null;
    return {
      page: `https://www.gbif.org/species/${found.usageKey}`,
      value: {
        title: about.vernacularName ?? about.canonicalName,
        rows: rows([
          ["What it is", CLASSES[about.class ?? ""] ?? KINGDOMS[about.kingdom ?? ""]],
          ["Scientific name", about.canonicalName],
          ["Order", about.order],
          ["Family", about.family],
        ]),
      },
    };
  },
};

const pages = z.tuple([
  z.looseObject({ total: z.number() }),
  z.array(z.object({ id: z.string(), name: z.string(), region: z.object({ value: z.string() }), capitalCity: z.string() })),
]);
const indicator = z.tuple([z.unknown(), z.array(z.object({ date: z.string(), value: z.number().nullable() })).nullable()]);
const countries = once(async () => {
  const found = await getFact("The World Bank", "https://api.worldbank.org/v2/country?format=json&per_page=400", pages);
  return found?.[1].filter((each) => each.region.value !== "Aggregates") ?? [];
});
/** "Egypt, Arab Rep." and "egypt" are the same place. */
const plain = (text: string) => text.toLowerCase().split(",")[0]!.replace(/[^a-z ]/g, "").trim();

const country: FactSource = {
  kind: "country",
  source: "The World Bank",
  fetch: async (name) => {
    const all = await countries();
    const found = all.find((each) => each.name.toLowerCase() === name) ?? all.find((each) => plain(each.name) === plain(name));
    if (!found) return null;
    const latest = async (what: string) => {
      const [, values] = (await getFact("The World Bank", `https://api.worldbank.org/v2/country/${found.id}/indicator/${what}?format=json&mrnev=1`, indicator)) ?? [];
      return values?.[0]?.value ? { year: values[0].date, value: values[0].value } : null;
    };
    const [people, land, life] = await Promise.all([latest("SP.POP.TOTL"), latest("AG.LND.TOTL.K2"), latest("SP.DYN.LE00.IN")]);
    return {
      page: `https://data.worldbank.org/country/${found.id}`,
      value: {
        title: found.name,
        rows: rows([
          ["Capital", found.capitalCity],
          ["Part of the world", found.region.value],
          [`People in ${people?.year}`, people && number(people.value)],
          ["Land", land && `${number(land.value)} km²`],
          [`People live on average, ${life?.year}`, life && `${number(life.value, 1)} years`],
        ]),
      },
    };
  },
};

export const factCards: FactSource[] = [element, planet, living, country];
