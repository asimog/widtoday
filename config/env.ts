import { z } from "zod/v4";

/**
 * The only file that reads the environment, and the only one that may name a provider.
 * Everything else asks `env()` or `readSetting()` and works with our own names.
 */

type Source = Record<string, string | undefined>;

/** Names some hosts set for us, used only when our own name is missing. */
const PROVIDER_NAMES: Record<string, string[]> = {
  // Supabase's marketplace add-on: the pooled address.
  DATABASE_URL: ["POSTGRES_URL"],
};

/** One setting by our name. An empty value counts as missing. */
export function readSetting(name: string, source: Source = process.env): string | undefined {
  for (const key of [name, ...(PROVIDER_NAMES[name] ?? [])]) {
    const value = source[key]?.trim();
    if (value) return value;
  }
  return undefined;
}

const httpAddress = z.url({ protocol: /^https?$/ });

const schema = z.object({
  /** A folder for the in-app database, or a Postgres address. */
  DATABASE_URL: z.string().default(".data/db"),
  /** A folder, or an S3 address. */
  FILES_URL: z.string().default(".data/files"),
  LIVE_UPDATES: z.enum(["off", "chats", "shared"]).default("off"),
  MODEL_BASE_URL: httpAddress.optional(),
  MODEL_API_KEY: z.string().optional(),
  MODEL_STRONG: z.string().optional(),
  MODEL_FAST: z.string().optional(),
  REPAIR_BASE_URL: httpAddress.optional(),
  REPAIR_API_KEY: z.string().optional(),
  SEARCH_BASE_URL: httpAddress.optional(),
  SEARCH_API_KEY: z.string().optional(),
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
    liveUpdates: s.LIVE_UPDATES,
    // Each service is null until everything it needs is set. The app must work without it.
    models:
      s.MODEL_BASE_URL && s.MODEL_API_KEY && s.MODEL_STRONG
        ? {
            baseUrl: s.MODEL_BASE_URL,
            apiKey: s.MODEL_API_KEY,
            strong: s.MODEL_STRONG,
            fast: s.MODEL_FAST ?? s.MODEL_STRONG,
          }
        : null,
    repair:
      s.REPAIR_BASE_URL && s.REPAIR_API_KEY
        ? { baseUrl: s.REPAIR_BASE_URL, apiKey: s.REPAIR_API_KEY }
        : null,
    search:
      s.SEARCH_BASE_URL && s.SEARCH_API_KEY
        ? { baseUrl: s.SEARCH_BASE_URL, apiKey: s.SEARCH_API_KEY }
        : null,
  };
}

export type Env = ReturnType<typeof parseEnv>;

let cached: Env | undefined;

export function env(): Env {
  return (cached ??= parseEnv(process.env));
}
