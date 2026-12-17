"use client";

import { useState } from "react";
import { RowsPhotoAlbum } from "react-photo-album";
import Lightbox from "yet-another-react-lightbox";
import "react-photo-album/rows.css";
import "yet-another-react-lightbox/styles.css";

type Given = { file: string; caption: string; width?: number; height?: number };

/** A photo's shape isn't known until it has loaded, so each starts as 4 by 3 and the rows settle. */
export default function PhotosView({ photos }: { photos: Given[] }) {
  const [open, setOpen] = useState(-1);
  const [shapes, setShapes] = useState<Record<string, [number, number]>>({});
  return (
    <>
      <RowsPhotoAlbum
        targetRowHeight={140}
        spacing={8}
        photos={photos.map(({ file, caption, width, height }) => ({
          key: file, src: `/api/files/${file}?preview`, alt: caption || "A photo", width: width ?? shapes[file]?.[0] ?? 4, height: height ?? shapes[file]?.[1] ?? 3,
        }))}
        componentsProps={{
          image: ({ photo }) => ({
            onLoad: ({ currentTarget: { naturalWidth, naturalHeight } }) => {
              const key = String(photo.key);
              if (naturalWidth && !shapes[key] && !photos.find((each) => each.file === key)?.width) setShapes((now) => ({ ...now, [key]: [naturalWidth, naturalHeight] }));
            },
          }),
        }}
        onClick={({ index }) => setOpen(index)}
      />
      <Lightbox open={open >= 0} index={Math.max(0, open)} close={() => setOpen(-1)} slides={photos.map(({ file, caption }) => ({ src: `/api/files/${file}`, alt: caption || "A photo" }))} />
    </>
  );
}
