import { z } from "zod/v4";

/**
 * The only file that reads the environment, and the only one that may name a provider.
 * Everything else asks `env()` or `readSetting()` and works with our own names.
 */

/** Copies kept in the browser would hide changes while the app is being built. */
export const inDevelopment = process.env.NODE_ENV !== "production";

type Source = Record<string, string | undefined>;

/** Names some hosts set for us, used only when our own name is missing. */
const PROVIDER_NAMES: Record<string, string[]> = {
  // Supabase's marketplace add-on: the pooled address.
  DATABASE_URL: ["POSTGRES_URL"],
  // Vercel's own name for the key its schedule sends.
  DAILY_KEY: ["CRON_SECRET"],
};

/** One setting by our name. An empty value counts as missing. */
export function readSetting(name: string, source: Source = process.env): string | undefined {
  for (const key of [name, ...(PROVIDER_NAMES[name] ?? [])]) {
    const value = source[key]?.trim();
    if (value) return value;
  }
  return undefined;
}

/** "input/cached input/output", in US dollars for a million tokens. */
const price = z
  .string()
  .regex(/^\d*\.?\d+\/\d*\.?\d+\/\d*\.?\d+$/)
  .transform((text) => {
    const [input, cached, output] = text.split("/").map(Number) as [number, number, number];
    return { input, cached, output };
  });

const httpAddress = z.url({ protocol: /^https?$/ });

/** How much a model thinks before it answers. */
export const EFFORTS = ["none", "minimal", "low", "medium", "high"] as const;
export type Effort = (typeof EFFORTS)[number];
const effort = z.enum(EFFORTS);

/**
 * The AI runs only on Nebius Token Factory's public endpoint, with models from its public catalogue.
 * Never a dedicated endpoint: no other address is accepted, and `server/platform/models` refuses any
 * model the public catalogue doesn't list as its own.
 */
export const PUBLIC_MODEL_ADDRESS = "https://api.tokenfactory.nebius.com/v1";
/** Who the public catalogue says owns its own models. A dedicated endpoint belongs to a project instead. */
export const PUBLIC_MODEL_OWNER = "system";
const publicModelAddress = httpAddress
  .transform((address) => address.replace(/\/+$/, ""))
  .refine((address) => address === PUBLIC_MODEL_ADDRESS, "Only the public endpoint is allowed.");

const schema = z.object({
  /** A folder for the in-app database, or a Postgres address. */
  DATABASE_URL: z.string().default(".data/db"),
  /** A folder, or an S3 address. */
  FILES_URL: z.string().default(".data/files"),
  /** Where people open WidToday. Used to write the links a command prints. */
  APP_ADDRESS: httpAddress.default("http://localhost:3000"),
  LIVE_UPDATES: z.enum(["off", "chats", "shared"]).default("chats"),
  /** OpenUI Inspect and Debug. "auto" shows it while developing only. It loads its code from jsDelivr. */
  OPENUI_DEBUGGER: z.enum(["auto", "on", "off"]).default("auto"),
  /** Always the public endpoint. Anything else is refused. */
  MODEL_BASE_URL: publicModelAddress.default(PUBLIC_MODEL_ADDRESS),
  MODEL_API_KEY: z.string().optional(),
  MODEL_STRONG: z.string().optional(),
  MODEL_FAST: z.string().optional(),
  MODEL_STRONG_PRICE: price.optional(),
  MODEL_FAST_PRICE: price.optional(),
  /** How much the model thinks first, for every job without its own level below. Left out, the provider decides. */
  MODEL_REASONING: effort.optional(),
  /** Sorting what a request means, and reading a description of the family. */
  MODEL_REASONING_SORT: effort.optional(),
  /** Making a new screen. */
  MODEL_REASONING_SCREEN: effort.optional(),
  /** Changing a screen someone already has. */
  MODEL_REASONING_CHANGE: effort.optional(),
  /** Doing something in the records, such as adding bread to the shopping list. */
  MODEL_REASONING_DO: effort.optional(),
  /** Writing a story, discovery, lesson, make or memory screen. */
  MODEL_REASONING_EXPERIENCE: effort.optional(),
  /** Planning a story with choices. */
  MODEL_REASONING_STORY: effort.optional(),
  /** The private Will Planner. */
  MODEL_REASONING_PLANNER: effort.optional(),
  REPAIR_BASE_URL: httpAddress.optional(),
  REPAIR_API_KEY: z.string().optional(),
  /** US dollars for one repair. */
  REPAIR_PRICE: z.coerce.number().nonnegative().optional(),
  /** Needed when FILES_URL is an address. */
  FILES_KEY_ID: z.string().optional(),
  FILES_SECRET: z.string().optional(),
  FILES_REGION: z.string().default("auto"),
  /** 32 random bytes in base64, for encrypting documents. Losing it loses the documents. */
  DATA_KEY: z
    .base64()
    .transform((text) => Buffer.from(text, "base64"))
    .refine((bytes) => bytes.length === 32)
    .optional(),
  /** Asked for when the first home is set up from the front door. Set it on a server others can reach. */
  SETUP_KEY: z.string().min(8).optional(),
  /** Lets the host's schedule, and nobody else, run the daily tidy. */
  DAILY_KEY: z.string().min(16).optional(),
  /** Testing only: a folder that keeps every AI answer, to study what failed. */
  AI_RUNS_FOLDER: z.string().optional(),
  SEARCH_BASE_URL: httpAddress.optional(),
  SEARCH_API_KEY: z.string().optional(),
  /** Where web search comes from: the Search API above, or a web-search MCP server below. */
  SEARCH_WITH: z.enum(["api", "mcp"]).default("api"),
  SEARCH_MCP_URL: httpAddress.optional(),
  SEARCH_MCP_KEY: z.string().optional(),
  /** The MCP server's search tool, and the names of its arguments. */
  SEARCH_MCP_TOOL: z.string().optional(),
  SEARCH_MCP_QUERY: z.string().default("query"),
  SEARCH_MCP_COUNT: z.string().optional(),
  /** The argument that limits a search to some sites. Without one, a child's search never uses this server. */
  SEARCH_MCP_SITES: z.string().optional(),
  /** Firecrawl reads the pages behind search results, and searches if the MCP server can't. */
  FIRECRAWL_BASE_URL: httpAddress.optional(),
  FIRECRAWL_API_KEY: z.string().optional(),
  PICTURE_BASE_URL: httpAddress.optional(),
  PICTURE_API_KEY: z.string().optional(),
  PICTURE_MODEL: z.string().optional(),
  /** US dollars for one picture. */
  PICTURE_PRICE: z.coerce.number().nonnegative().optional(),
  NARRATION_BASE_URL: httpAddress.optional(),
  NARRATION_API_KEY: z.string().optional(),
  NARRATION_MODEL: z.string().optional(),
  NARRATION_VOICE: z.string().optional(),
  /** US dollars for a million characters read aloud. */
  NARRATION_PRICE: z.coerce.number().nonnegative().optional(),
});

export function parseEnv(source: Source) {
  const given = Object.fromEntries(
    Object.keys(schema.shape).map((name) => [name, readSetting(name, source)]),
  );
  const result = schema.safeParse(given);
  if (!result.success) {
    // Name the settings only. Their values may be keys.
    const names = [...new Set(result.error.issues.map((issue) => issue.path.join(".")))];
    throw new Error(`These settings are not valid: ${names.join(", ")}. See .env.example.`);
  }
  const s = result.data;

  return {
    databaseUrl: s.DATABASE_URL,
    filesUrl: s.FILES_URL,
    filesAccess:
      s.FILES_KEY_ID && s.FILES_SECRET ? { keyId: s.FILES_KEY_ID, secret: s.FILES_SECRET, region: s.FILES_REGION } : null,
    dataKey: s.DATA_KEY ?? null,
    dailyKey: s.DAILY_KEY ?? null,
    setupKey: s.SETUP_KEY ?? null,
    appAddress: s.APP_ADDRESS.replace(/\/+$/, ""),
    liveUpdates: s.LIVE_UPDATES,
    openuiDebugger: s.OPENUI_DEBUGGER === "on" || (s.OPENUI_DEBUGGER === "auto" && inDevelopment),
    aiRunsFolder: s.AI_RUNS_FOLDER ?? null,
    // Each service is null until everything it needs is set. The app must work without it.
    models:
      s.MODEL_API_KEY && s.MODEL_STRONG
        ? {
            baseUrl: s.MODEL_BASE_URL,
            apiKey: s.MODEL_API_KEY,
            strong: { id: s.MODEL_STRONG, price: s.MODEL_STRONG_PRICE },
            fast: s.MODEL_FAST
              ? { id: s.MODEL_FAST, price: s.MODEL_FAST_PRICE }
              : { id: s.MODEL_STRONG, price: s.MODEL_STRONG_PRICE },
            // Each job's own level, or the default for all of them, or the provider's own choice.
            reasoning: {
              sort: s.MODEL_REASONING_SORT ?? s.MODEL_REASONING,
              screen: s.MODEL_REASONING_SCREEN ?? s.MODEL_REASONING,
              change: s.MODEL_REASONING_CHANGE ?? s.MODEL_REASONING,
              do: s.MODEL_REASONING_DO ?? s.MODEL_REASONING,
              experience: s.MODEL_REASONING_EXPERIENCE ?? s.MODEL_REASONING,
              story: s.MODEL_REASONING_STORY ?? s.MODEL_REASONING,
              planner: s.MODEL_REASONING_PLANNER ?? s.MODEL_REASONING,
            },
          }
        : null,
    repair:
      s.REPAIR_BASE_URL && s.REPAIR_API_KEY
        ? { baseUrl: s.REPAIR_BASE_URL, apiKey: s.REPAIR_API_KEY, price: s.REPAIR_PRICE }
        : null,
    search:
      s.SEARCH_BASE_URL && s.SEARCH_API_KEY
        ? { baseUrl: s.SEARCH_BASE_URL, apiKey: s.SEARCH_API_KEY }
        : null,
    // Web pages from a web-search MCP server instead of the Search API. Pictures still come from the API.
    searchServer:
      s.SEARCH_WITH === "mcp" && s.SEARCH_MCP_URL && s.SEARCH_MCP_TOOL
        ? { url: s.SEARCH_MCP_URL, key: s.SEARCH_MCP_KEY ?? null, tool: s.SEARCH_MCP_TOOL, query: s.SEARCH_MCP_QUERY, count: s.SEARCH_MCP_COUNT ?? null, sites: s.SEARCH_MCP_SITES ?? null }
        : null,
    firecrawl: s.FIRECRAWL_API_KEY
      ? { baseUrl: s.FIRECRAWL_BASE_URL ?? "https://api.firecrawl.dev", apiKey: s.FIRECRAWL_API_KEY }
      : null,
    pictures:
      s.PICTURE_BASE_URL && s.PICTURE_API_KEY && s.PICTURE_MODEL
        ? { baseUrl: s.PICTURE_BASE_URL, apiKey: s.PICTURE_API_KEY, model: s.PICTURE_MODEL, price: s.PICTURE_PRICE }
        : null,
    // ElevenLabs takes the voice in its address and its key in its own header; others take OpenAI-style requests.
    narration:
      s.NARRATION_BASE_URL && s.NARRATION_API_KEY && s.NARRATION_MODEL && s.NARRATION_VOICE
        ? { baseUrl: s.NARRATION_BASE_URL, apiKey: s.NARRATION_API_KEY, model: s.NARRATION_MODEL, voice: s.NARRATION_VOICE, price: s.NARRATION_PRICE, style: new URL(s.NARRATION_BASE_URL).hostname.endsWith("elevenlabs.io") ? ("voice-path" as const) : ("speech" as const) }
        : null,
  };
}

export type Env = ReturnType<typeof parseEnv>;

let cached: Env | undefined;

export function env(): Env {
  return (cached ??= parseEnv(process.env));
}
