import { limits } from "@/config/limits";

export type FileKind = "photo" | "voice" | "video" | "drawing" | "document";

const starts = (...bytes: (number | null)[]) => (head: Uint8Array) =>
  bytes.every((byte, index) => byte === null || head[index] === byte);
const ascii = (text: string, at = 0) => (head: Uint8Array) =>
  [...text].every((letter, index) => head[at + index] === letter.charCodeAt(0));
const both = (...checks: ((head: Uint8Array) => boolean)[]) => (head: Uint8Array) => checks.every((check) => check(head));

const JPEG = starts(0xff, 0xd8, 0xff);
const PNG = starts(0x89, 0x50, 0x4e, 0x47);
const WEBP = both(ascii("RIFF"), ascii("WEBP", 8));
const MP4 = ascii("ftyp", 4);
const WEBM = starts(0x1a, 0x45, 0xdf, 0xa3);
const OGG = ascii("OggS");
const MP3 = (head: Uint8Array) => ascii("ID3")(head) || (head[0] === 0xff && (head[1]! & 0xe0) === 0xe0);
const WAV = both(ascii("RIFF"), ascii("WAVE", 8));
const PDF = ascii("%PDF-");

/**
 * The only types that are accepted, each with how its first bytes must look. What the browser says
 * a file is counts for nothing. SVG and HTML are left out because they can run code.
 */
const TYPES: Record<FileKind, Record<string, (head: Uint8Array) => boolean>> = {
  photo: { "image/jpeg": JPEG, "image/png": PNG, "image/webp": WEBP },
  drawing: { "image/png": PNG, "image/webp": WEBP },
  voice: { "audio/webm": WEBM, "audio/mp4": MP4, "audio/ogg": OGG, "audio/mpeg": MP3, "audio/wav": WAV },
  video: { "video/mp4": MP4, "video/webm": WEBM },
  document: { "application/pdf": PDF, "image/jpeg": JPEG, "image/png": PNG },
};

/** Without the extra part, such as the codec. */
export const plainType = (type: string) => type.split(";")[0]!.trim().toLowerCase();

export const isAllowed = (kind: FileKind, type: string) => plainType(type) in TYPES[kind];
export const looksRight = (kind: FileKind, type: string, head: Uint8Array) => TYPES[kind][plainType(type)]?.(head) ?? false;

const megabytes = (bytes: number) => `${Math.round(bytes / 1024 / 1024)} MB`;

/** Says what is too big and what to do about it, or null if it fits. */
export function tooBig(kind: FileKind, bytes: number, seconds: number | undefined): string | null {
  const limit = limits();
  const most = {
    photo: limit.photoUploadBytes,
    drawing: limit.photoUploadBytes,
    voice: limit.voiceBytes,
    video: limit.videoBytes,
    document: limit.documentBytes,
  }[kind];
  if (bytes > most) return `That is ${megabytes(bytes)}, and the most is ${megabytes(most)}. Choose a smaller one.`;
  const longest = { voice: limit.voiceSeconds, video: limit.videoSeconds }[kind as "voice" | "video"];
  if (longest && seconds && seconds > longest) {
    return `That is ${Math.round(seconds)} seconds long, and the most is ${longest}. Make a shorter one.`;
  }
  return null;
}
