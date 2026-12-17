import { page } from "@/app/session";
import { myFiles, storageUsed } from "@/server/files";
import { Photos } from "./Photos";

export default async function PhotosPage() {
  const { photos, storage } = await page(async (session) => ({ photos: await myFiles(session, { kinds: ["photo", "drawing"] }), storage: await storageUsed(session, {}) }));
  return <Photos photos={photos.map(({ id, caption, width, height }) => ({ id, caption: caption ?? "", width: width ?? 4, height: height ?? 3 }))} full={storage.mine.nearlyFull || storage.household.nearlyFull} />;
}
