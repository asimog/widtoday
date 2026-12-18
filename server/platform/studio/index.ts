import { env } from "@/config/env";
import { LookupFailed } from "@/server/platform/search";

/**
 * Two optional services, for pictures and for reading aloud. Any address that speaks the common
 * OpenAI-style requests works, so a provider is chosen in settings. Everything works without them.
 */
export type Made = { body: Uint8Array; type: string };
export const studioIsSet = (kind: "picture" | "narration") => Boolean(kind === "picture" ? env().pictures : env().narration);

async function ask(service: string, address: string, key: string, body: object, headers: Record<string, string> = { authorization: `Bearer ${key}` }) {
  let response: Response;
  try {
    response = await fetch(address, {
      method: "POST",
      headers: { ...headers, "content-type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(90_000),
    });
  } catch {
    throw new LookupFailed(service, undefined);
  }
  if (!response.ok) throw new LookupFailed(service, response.status, Object.fromEntries(response.headers));
  return response;
}
const at = (base: string, path: string) => `${base.replace(/\/+$/, "")}/${path}`;

/** What is really in the file, whatever the service says it sent. */
function pictureType(body: Uint8Array) {
  if (body[0] === 0xff && body[1] === 0xd8) return "image/jpeg";
  if (body[0] === 0x89 && body[1] === 0x50) return "image/png";
  if (Buffer.from(body.subarray(8, 12)).toString("latin1") === "WEBP") return "image/webp";
  throw new LookupFailed("The picture service", undefined);
}

export async function makePicture(prompt: string): Promise<Made> {
  const service = env().pictures!;
  const response = await ask("The picture service", at(service.baseUrl, "images/generations"), service.apiKey, {
    model: service.model, prompt, n: 1, size: "1024x768", response_format: "b64_json",
  });
  const { data } = (await response.json()) as { data?: { b64_json?: string }[] };
  const body = new Uint8Array(Buffer.from(data?.[0]?.b64_json ?? "", "base64"));
  return { body, type: pictureType(body) };
}

/** Services take a few thousand characters at a time, so long words are read in pieces, cut between sentences. */
export function inPieces(words: string, most = 3500): string[] {
  const pieces: string[] = [];
  for (const sentence of words.match(/[^.!?\n]+[.!?\n]*["”’']*\s*|[.!?\n]+/g) ?? []) {
    const last = pieces.length - 1;
    if (last >= 0 && (pieces[last] + sentence).length <= most) pieces[last] += sentence;
    else for (let from = 0; from < sentence.length; from += most) pieces.push(sentence.slice(from, from + most));
  }
  return pieces.map((each) => each.trim()).filter(Boolean);
}

export async function readAloud(words: string): Promise<Made> {
  const service = env().narration!;
  const parts: Uint8Array[] = [];
  for (const input of inPieces(words)) {
    // A service that takes the voice in its address, with its key in its own header, or the OpenAI-style one.
    const response =
      service.style === "voice-path"
        ? await ask("The reading voice", at(service.baseUrl, `text-to-speech/${encodeURIComponent(service.voice)}?output_format=mp3_44100_128`), service.apiKey, { text: input, model_id: service.model }, { "xi-api-key": service.apiKey, accept: "audio/mpeg" })
        : await ask("The reading voice", at(service.baseUrl, "audio/speech"), service.apiKey, { model: service.model, voice: service.voice, input, response_format: "mp3" });
    parts.push(new Uint8Array(await response.arrayBuffer()));
  }
  const body = new Uint8Array(Buffer.concat(parts));
  const sound = body[0] === 0xff || Buffer.from(body.subarray(0, 3)).toString("latin1") === "ID3";
  if (!sound) throw new LookupFailed("The reading voice", undefined);
  return { body, type: "audio/mpeg" };
}

/** US dollars for one picture, or for reading some words. Null when no price is set, and then it doesn't run. */
export function priceOf(kind: "picture" | "narration", words: string): number | null {
  if (kind === "picture") return env().pictures?.price ?? null;
  const price = env().narration?.price;
  return price === undefined ? null : (words.length * price) / 1_000_000;
}
