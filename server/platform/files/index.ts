import { createReadStream } from "node:fs";
import { mkdir, open, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import { AwsClient } from "aws4fetch";
import { env } from "@/config/env";

/**
 * A private store for photos, recordings and documents: a folder, or anything that speaks S3.
 * Nothing here decides who may see a file. That is checked before any of this is called.
 */
export type FileStore = {
  /** An address the browser can send one file to, or null if it must send it to us. */
  uploadTo: (key: string, type: string, bytes: number, seconds: number) => Promise<{ url: string; headers: Record<string, string> } | null>;
  put: (key: string, body: Uint8Array, type: string) => Promise<void>;
  /** The whole file, or part of it. Null if it isn't there. */
  read: (key: string, range?: { start: number; end?: number }) => Promise<{ body: ReadableStream<Uint8Array>; bytes: number } | null>;
  remove: (key: string) => Promise<void>;
};

const KEY = /^[0-9a-f-]+(\/[0-9a-z-]+)+$/;
const checked = (key: string) => {
  // Keys are made only from ids, so this can never reach outside the store.
  if (!KEY.test(key)) throw new Error("That isn't a file key.");
  return key;
};

function folderStore(folder: string): FileStore {
  const at = (key: string) => path.join(path.resolve(folder), ...checked(key).split("/"));
  return {
    uploadTo: async () => null,
    put: async (key, body) => {
      await mkdir(path.dirname(at(key)), { recursive: true });
      await writeFile(at(key), body);
    },
    read: async (key, range) => {
      const found = await stat(at(key)).catch(() => null);
      if (!found) return null;
      // Opening it first means a missing file is noticed here, and not halfway through sending it.
      await (await open(at(key))).close();
      const stream = createReadStream(at(key), range && { start: range.start, end: range.end });
      return { body: Readable.toWeb(stream) as ReadableStream<Uint8Array>, bytes: found.size };
    },
    remove: (key) => rm(at(key), { force: true }),
  };
}

type S3 = { address: string; keyId: string; secret: string; region: string };

function s3Store({ address, keyId, secret, region }: S3): FileStore {
  const client = new AwsClient({ accessKeyId: keyId, secretAccessKey: secret, region, service: "s3" });
  const at = (key: string) => `${address.replace(/\/+$/, "")}/${checked(key)}`;
  const must = async (response: Response, doing: string) => {
    if (!response.ok) throw new Error(`The file store answered with error ${response.status} while ${doing}.`);
    return response;
  };
  return {
    uploadTo: async (key, type, bytes, seconds) => {
      const url = new URL(at(key));
      url.searchParams.set("X-Amz-Expires", String(seconds));
      const headers = { "content-type": type, "content-length": String(bytes) };
      // Signing the headers means nothing of another kind or size can be sent with it.
      const signed = await client.sign(url, { method: "PUT", headers, aws: { signQuery: true, allHeaders: true } });
      return { url: signed.url, headers: { "content-type": type } };
    },
    put: async (key, body, type) => {
      await must(await client.fetch(at(key), { method: "PUT", body: body as BodyInit, headers: { "content-type": type } }), "saving");
    },
    read: async (key, range) => {
      const headers = range ? { range: `bytes=${range.start}-${range.end ?? ""}` } : undefined;
      const response = await client.fetch(at(key), { headers });
      if (response.status === 404) return null;
      await must(response, "opening");
      const whole = response.headers.get("content-range")?.split("/")[1] ?? response.headers.get("content-length");
      return { body: response.body!, bytes: Number(whole) };
    },
    remove: async (key) => {
      const response = await client.fetch(at(key), { method: "DELETE" });
      if (response.status !== 404) await must(response, "deleting");
    },
  };
}

/** FILES_URL chooses which: a folder path, or the https address of a bucket. */
export function makeStore(url: string, s3: Omit<S3, "address"> | null): FileStore {
  if (!/^https?:\/\//.test(url)) return folderStore(url);
  if (!s3) throw new Error("FILES_URL is an address, so FILES_KEY_ID and FILES_SECRET must be set too.");
  return s3Store({ address: url, ...s3 });
}

let store: FileStore | undefined;

export function files(): FileStore {
  const { filesUrl, filesAccess } = env();
  return (store ??= makeStore(filesUrl, filesAccess));
}

/** Lets tests choose the store. */
export const setStore = (given: FileStore | undefined) => void (store = given);
