import { appAction } from "./app-action";

type Address = { url: string; headers: Record<string, string> } | null;

async function shrink(image: Blob, longest: number, quality = 0.82) {
  const bitmap = await createImageBitmap(image);
  const scale = Math.min(1, longest / Math.max(bitmap.width, bitmap.height));
  const canvas = new OffscreenCanvas(Math.round(bitmap.width * scale), Math.round(bitmap.height * scale));
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return { blob: await canvas.convertToBlob({ type: "image/webp", quality }), width: canvas.width, height: canvas.height };
}

/** Sends a file in three steps. Photos are made smaller first, which saves space and the person's data. */
export async function upload(
  kind: "photo" | "drawing" | "voice" | "document",
  file: Blob,
  about: { caption?: string; seconds?: number; longest?: number } = {},
): Promise<{ ok: true; id: string } | { ok: false; message: string }> {
  let body = file;
  let more: { width?: number; height?: number } = {};
  let preview: Blob | null = null;
  if (kind === "photo" || kind === "drawing") {
    try {
      const whole = await shrink(file, about.longest ?? 1600);
      body = whole.blob;
      more = { width: whole.width, height: whole.height };
      preview = (await shrink(file, 400, 0.7)).blob;
    } catch {
      return { ok: false, message: "That picture couldn't be opened. Try another one." };
    }
  }
  const started = await appAction<{ id: string; file: Address; preview: Address }>("start_upload", {
    kind, type: body.type, bytes: body.size, ...more, caption: about.caption ?? null,
    ...(about.seconds ? { seconds: about.seconds } : {}), ...(preview ? { previewType: preview.type, previewBytes: preview.size } : {}),
  });
  if (!started.ok) return started;
  const { id } = started.result;
  const put = async (part: Blob, to: Address, query = "") => {
    const sent = await fetch(to?.url ?? `/api/files/${id}${query}`, { method: "PUT", body: part, headers: to?.headers });
    if (!sent.ok) throw new Error(String(sent.status));
  };
  try {
    await put(body, started.result.file);
    if (preview) await put(preview, started.result.preview, "?preview");
  } catch {
    return { ok: false, message: "That didn't arrive. Check your connection and try again." };
  }
  const finished = await appAction("finish_upload", { id });
  return finished.ok ? { ok: true, id } : finished;
}
