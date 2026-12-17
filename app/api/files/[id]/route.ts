import { z } from "zod/v4";
import { answer } from "@/app/session";
import { limits } from "@/config/limits";
import { openFile, receiveUpload } from "@/server/files";
import { NotFound, NotValid } from "@/server/permissions/refusals";

type Params = { params: Promise<{ id: string }> };

async function fileId({ params }: Params) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) throw new NotFound();
  return id;
}

/** Shows a file to someone who may see it. `?preview` gives the small picture. */
export async function GET(request: Request, given: Params) {
  return answer(async (session) => {
    const id = await fileId(given);
    const preview = new URL(request.url).searchParams.has("preview");
    const asked = /^bytes=(\d+)-(\d*)$/.exec(request.headers.get("range") ?? "");
    const range = asked ? { start: Number(asked[1]), end: asked[2] ? Number(asked[2]) : undefined } : undefined;
    const file = await openFile(session, { id, preview, range });

    const headers: Record<string, string> = {
      "content-type": file.type,
      // Kept only by this person's browser, and checked with us again each time.
      "cache-control": "private, no-cache",
      "x-content-type-options": "nosniff",
      "content-security-policy": "default-src 'none'; sandbox",
      "content-disposition": "inline",
      "cross-origin-resource-policy": "same-origin",
      "accept-ranges": "bytes",
      // Only small pictures are kept on the device, for when the server can't be reached.
      ...(preview && file.type.startsWith("image/") ? { "x-keep": "yes" } : {}),
    };
    if (!file.partial || !range) return new Response(file.body, { headers: { ...headers, "content-length": String(file.bytes) } });
    if (range.start >= file.bytes) return new Response(null, { status: 416, headers: { "content-range": `bytes */${file.bytes}` } });
    const last = Math.min(range.end ?? file.bytes - 1, file.bytes - 1);
    return new Response(file.body, {
      status: 206,
      headers: { ...headers, "content-length": String(last - range.start + 1), "content-range": `bytes ${range.start}-${last}/${file.bytes}` },
    });
  });
}

/** Takes the bytes of an upload that was started, when they can't go straight to the store. */
export async function PUT(request: Request, given: Params) {
  return answer(async (session) => {
    const id = await fileId(given);
    const { photoUploadBytes, videoBytes, voiceBytes, documentBytes } = limits();
    const most = Math.max(photoUploadBytes, videoBytes, voiceBytes, documentBytes);
    if (Number(request.headers.get("content-length") ?? 0) > most) throw new NotValid("That file is too big.");
    const part = new URL(request.url).searchParams.has("preview") ? "preview" : "file";
    const body = new Uint8Array(await request.arrayBuffer());
    if (body.byteLength > most) throw new NotValid("That file is too big.");
    await receiveUpload(session, { id, part, body });
    return Response.json({ ok: true });
  });
}
