import { randomBytes } from "node:crypto";
import { mkdtempSync } from "node:fs";
import { createServer, type Server } from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { finishUpload, myFiles, openFile, receiveUpload, startUpload, storageUsed, tidyFiles, type NewFile } from "@/server/files";
import { makeStore, setStore, type FileStore } from "@/server/platform/files";
import { setSharing } from "@/server/permissions/sharing";
import type { Session } from "@/server/people";
import { files } from "@/server/files/tables";
import { freshHome, type TestHome } from "./home";

const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), randomBytes(5000)]);
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), randomBytes(300)]);
const PDF = Buffer.concat([Buffer.from("%PDF-1.7\nPolicy number 4471\n"), randomBytes(200)]);

const kept = new Map<string, Buffer>();
let s3: Server;
let home: TestHome;

/** Stands in for an S3 service. It checks nothing about signatures, so it proves only how we use one. */
function fakeS3() {
  return createServer((request, response) => {
    const key = new URL(request.url!, "http://s3").pathname;
    if (!request.headers.authorization && !request.url!.includes("X-Amz-Signature=")) return void response.writeHead(403).end();
    const found = kept.get(key);
    if (request.method === "PUT") {
      const parts: Buffer[] = [];
      request.on("data", (part: Buffer) => parts.push(part));
      request.on("end", () => {
        kept.set(key, Buffer.concat(parts));
        response.writeHead(200).end();
      });
    } else if (request.method === "DELETE") {
      kept.delete(key);
      response.writeHead(204).end();
    } else if (!found) response.writeHead(404).end();
    else {
      const range = /bytes=(\d+)-(\d*)/.exec(request.headers.range ?? "");
      if (!range) return void response.writeHead(200, { "content-length": found.length }).end(found);
      const part = found.subarray(Number(range[1]), range[2] ? Number(range[2]) + 1 : undefined);
      response.writeHead(206, { "content-range": `bytes ${range[1]}-${Number(range[1]) + part.length - 1}/${found.length}` }).end(part);
    }
  });
}

beforeAll(async () => {
  vi.stubEnv("DATA_KEY", randomBytes(32).toString("base64"));
  home = await freshHome();
  s3 = fakeS3();
  await new Promise<void>((resolve) => s3.listen(0, "127.0.0.1", resolve));
});
afterAll(async () => {
  vi.unstubAllEnvs();
  setStore(undefined);
  s3.close();
  await home.connection.close();
});

/** Adds a file the way a browser does: straight to the store when it gives an address, or through us. */
async function upload(session: Session, body: Buffer, about: Omit<NewFile, "bytes">, preview?: Buffer) {
  const started = await startUpload(session, {
    ...about,
    bytes: body.length,
    ...(preview ? { previewBytes: preview.length, previewType: "image/jpeg" } : {}),
  });
  for (const [part, bytes, to] of [["file", body, started.file], ["preview", preview, started.preview]] as const) {
    if (!bytes) continue;
    if (to) expect((await fetch(to.url, { method: "PUT", body: new Uint8Array(bytes), headers: to.headers })).ok).toBe(true);
    else await receiveUpload(session, { id: started.id, part, body: bytes });
  }
  return started.id;
}

const read = async (session: Session, id: string, more: { preview?: boolean; range?: { start: number; end?: number } } = {}) => {
  const file = await openFile(session, { id, ...more });
  return Buffer.from(await new Response(file.body).arrayBuffer());
};

const stores: [string, () => FileStore][] = [
  ["a folder", () => makeStore(path.join(mkdtempSync(path.join(tmpdir(), "widtoday-files-")), "files"), null)],
  ["an S3 store", () => makeStore(`http://127.0.0.1:${(s3.address() as { port: number }).port}/bucket`, { keyId: "id", secret: "secret", region: "auto" })],
];

describe.each(stores)("files kept in %s", (_, make) => {
  beforeAll(() => setStore(make()));
  const hidden = (work: Promise<unknown>) => expect(work).rejects.toThrow("not_found");

  it("open only once they have arrived, and a photo to everyone at home", async () => {
    const started = await startUpload(home.mother, { kind: "photo", type: "image/png", bytes: PNG.length });
    await hidden(openFile(home.mother, { id: started.id }));

    const id = await upload(home.mother, PNG, { kind: "photo", type: "image/png", caption: "The beach" }, JPEG);
    await finishUpload(home.mother, { id });
    expect((await read(home.mother, id)).equals(PNG)).toBe(true);
    expect((await read(home.mother, id, { preview: true })).equals(JPEG)).toBe(true);
    expect((await read(home.mother, id, { range: { start: 4, end: 9 } })).equals(PNG.subarray(4, 10))).toBe(true);
    // Every photo is shared with everyone at home.
    for (const other of [home.father, home.son]) {
      expect((await read(other, id)).equals(PNG)).toBe(true);
      expect(await myFiles(other, { kinds: ["photo"] })).toContainEqual(expect.objectContaining({ id, caption: "The beach" }));
    }
    // Other files stay with the person until they share them.
    const drawing = await upload(home.mother, PNG, { kind: "drawing", type: "image/png" });
    await finishUpload(home.mother, { id: drawing });
    await hidden(openFile(home.father, { id: drawing }));
    await setSharing(home.mother, { id: drawing, people: [{ person: home.id("Son"), can: "see" }], everyone: null });
    expect((await read(home.son, drawing)).equals(PNG)).toBe(true);
    await hidden(openFile(home.father, { id: drawing }));
  });

  it("are refused when they aren't what they say, whatever the browser calls them", async () => {
    const page = Buffer.from("<html><script>alert(1)</script></html>");
    const id = await upload(home.mother, page, { kind: "photo", type: "image/png" });
    await expect(finishUpload(home.mother, { id })).rejects.toThrow("isn't what it says");
    await hidden(openFile(home.mother, { id }));
    await expect(startUpload(home.mother, { kind: "photo", type: "image/svg+xml", bytes: 10 })).rejects.toThrow("can't be added");
    await expect(startUpload(home.mother, { kind: "document", type: "text/html", bytes: 10 })).rejects.toThrow("can't be added");
  });

  it("can't be finished or filled by anyone else", async () => {
    const { id } = await startUpload(home.mother, { kind: "photo", type: "image/png", bytes: PNG.length });
    await hidden(receiveUpload(home.father, { id, part: "file", body: PNG }));
    await hidden(finishUpload(home.father, { id }));
    await expect(receiveUpload(home.mother, { id, part: "file", body: PNG.subarray(1) })).rejects.toThrow("arrive whole");
  });

  it("keep documents encrypted in the store", async () => {
    const id = await upload(home.mother, PDF, { kind: "document", type: "application/pdf", caption: "House insurance" });
    await finishUpload(home.mother, { id });
    expect((await read(home.mother, id)).equals(PDF)).toBe(true);
    for (const stored of kept.values()) expect(stored.includes("Policy number")).toBe(false);
  });

  it("are taken away by the daily tidy if they never finished arriving", async () => {
    const { id } = await startUpload(home.father, { kind: "voice", type: "audio/webm;codecs=opus", bytes: 100 });
    await home.connection.db.update(files).set({ createdAt: new Date(Date.now() - 60 * 60 * 1000) });
    const { removed, failed } = await tidyFiles();
    expect(removed).toBeGreaterThan(0);
    expect(failed).toBe(0);
    await hidden(finishUpload(home.father, { id }));
  });
});

it("says the limit and what to do when something is too big or there is no room", async () => {
  const photo = { kind: "photo" as const, type: "image/jpeg" };
  await expect(startUpload(home.aunt, { ...photo, bytes: 50 * 1024 * 1024 })).rejects.toThrow("That is 50 MB, and the most is 10 MB. Choose a smaller one.");
  await expect(startUpload(home.aunt, { kind: "voice", type: "audio/webm", bytes: 1000, seconds: 400 })).rejects.toThrow("the most is 300");
  for (let count = 0; count < 30; count++) await startUpload(home.aunt, { ...photo, bytes: 10 * 1024 * 1024 });
  await expect(startUpload(home.aunt, { ...photo, bytes: 1024 })).rejects.toThrow("Your storage is full");
  expect((await storageUsed(home.aunt, {})).mine.nearlyFull).toBe(true);
});
