import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { env } from "@/config/env";

/**
 * Encrypts documents before they are stored, so a copy of the file store is not enough to read
 * them. This isn't end-to-end encryption: the server holds the key.
 */
const VERSION = 1;

function key() {
  const { dataKey } = env();
  if (!dataKey) throw new Error("DATA_KEY isn't set, so documents can't be kept safely.");
  return dataKey;
}

export const canEncrypt = () => env().dataKey !== null;

export function encrypt(plain: Uint8Array): Uint8Array {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const body = Buffer.concat([cipher.update(plain), cipher.final()]);
  return Buffer.concat([Buffer.from([VERSION]), iv, cipher.getAuthTag(), body]);
}

/** Words that may only be read through the app, such as about someone's health. Kept as text. */
export const seal = (value: unknown) => Buffer.from(encrypt(Buffer.from(JSON.stringify(value)))).toString("base64");
export const unseal = (kept: string): unknown => JSON.parse(Buffer.from(decrypt(Buffer.from(kept, "base64"))).toString("utf8"));

/** Throws if the key is wrong or anything was changed. */
export function decrypt(stored: Uint8Array): Uint8Array {
  const bytes = Buffer.from(stored);
  if (bytes[0] !== VERSION) throw new Error("This was encrypted in a way that isn't known.");
  const decipher = createDecipheriv("aes-256-gcm", key(), bytes.subarray(1, 13));
  decipher.setAuthTag(bytes.subarray(13, 29));
  return Buffer.concat([decipher.update(bytes.subarray(29)), decipher.final()]);
}
