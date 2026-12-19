"use client";

import { useState, type SyntheticEvent } from "react";
import { action, defineComponent } from "@openuidev/react-lang";
import { ColumnsPhotoAlbum, MasonryPhotoAlbum, RowsPhotoAlbum, type Photo as AlbumPhoto } from "react-photo-album";
import Lightbox from "yet-another-react-lightbox";
import { z } from "zod/v4";
import { listOf, shown, useCalm, usePress } from "@/components/kit";
import "react-photo-album/rows.css";
import "react-photo-album/columns.css";
import "react-photo-album/masonry.css";
import "yet-another-react-lightbox/styles.css";

/*
 * The family's photos in one of three layouts, opened large when one is pressed. `photos` are file
 * ids and `captions` go with them. A caption is the photo's alt text and its title, so it is never
 * lost when the space is short. There is no slideshow: a person moves through the photos themselves.
 * Saved screens store props by position, so any new prop goes at the end.
 */

const FILE = /^[\w-]{8,}$/;
const CAPTION = "A photo";

export const Gallery = defineComponent({
  name: "Gallery",
  description:
    "The family's photos in a rows, grid or masonry layout. Pressing one opens it large; arrow keys and Escape work, and focus comes back. `photos` are file ids and `captions` go with them. Use it only when there are photos to show.",
  props: z.object({
    photos: z.array(z.string()).describe("the photos' file ids"),
    captions: z.array(z.string()).optional().describe("what each photo shows, in the same order as `photos`. It is also the alt text"),
    layout: z.string().optional().describe("rows is the default; grid is even squares; masonry keeps each photo's shape. Anything else is rows"),
    action: action().optional().describe("does something with the whole gallery, such as opening the album"),
    label: z.string().max(120).optional().describe("what the gallery is, and what its button says"),
  }),
  component: function GalleryView({ props }) {
    const calm = useCalm();
    const { press, busy } = usePress(shown(props.label) || "Open", props.action);
    const [open, setOpen] = useState(-1);
    const [shapes, setShapes] = useState<Record<string, [number, number]>>({});
    const found = listOf(props.photos)
      .map((file, index) => ({ file: shown(file), caption: shown(listOf(props.captions)[index]) }))
      .filter((photo) => FILE.test(photo.file));
    const asked = shown(props.layout);
    // A layout word the family did not expect still shows photos, as rows.
    const layout = asked === "grid" || asked === "masonry" ? asked : "rows";
    const label = shown(props.label);
    const album = found.map(({ file, caption }) => ({
      key: file,
      src: `/api/files/${file}?preview`,
      alt: caption || CAPTION,
      width: shapes[file]?.[0] ?? 4,
      height: shapes[file]?.[1] ?? 3,
    }));
    const remember = (photo: AlbumPhoto) => (event: SyntheticEvent<HTMLImageElement>) => {
      const { naturalWidth, naturalHeight } = event.currentTarget;
      if (!naturalWidth || !naturalHeight) return;
      const key = String(photo.key);
      setShapes((now) => (now[key] ? now : { ...now, [key]: [naturalWidth, naturalHeight] }));
    };
    const buttons = {
      photos: album,
      spacing: 8,
      defaultContainerWidth: 640,
      onClick: ({ index }: { index: number }) => setOpen(index),
      componentsProps: {
        image: ({ photo }: { photo: AlbumPhoto }) => ({ title: photo.alt, onLoad: remember(photo) }),
      },
    };
    const columns = (width: number) => (width < 420 ? 2 : width < 760 ? 3 : 4);
    const picture =
      layout === "grid" ? <ColumnsPhotoAlbum {...buttons} columns={columns} /> : layout === "masonry" ? <MasonryPhotoAlbum {...buttons} columns={columns} /> : <RowsPhotoAlbum {...buttons} targetRowHeight={140} />;
    if (!found.length) {
      return (
        <figure className="wt-card wt-gallery" data-kind="gallery" data-layout={layout} aria-label={label || "Photos"}>
          <p className="wt-text">{label || "No photos yet."}</p>
          {props.action && <button type="button" className="wt-button" data-style="quiet" aria-busy={busy} onClick={() => void press()}>{label || "Open"}</button>}
        </figure>
      );
    }
    return (
      <figure className="wt-card wt-gallery" data-kind="gallery" data-layout={layout} aria-label={label || "Photos"}>
        {label && !props.action && <figcaption className="wt-gallery-label">{label}</figcaption>}
        {picture}
        {props.action && (
          <button type="button" className="wt-button wt-gallery-action" data-style="quiet" aria-busy={busy} onClick={() => void press()}>{label || "Open"}</button>
        )}
        <Lightbox
          open={open >= 0}
          index={Math.max(0, open)}
          close={() => setOpen(-1)}
          slides={found.map(({ file, caption }) => ({ src: `/api/files/${file}`, alt: caption || CAPTION }))}
          // No autoplay, and the lightbox itself keeps arrow keys, Escape and returning focus.
          carousel={{ finite: true }}
          animation={{ fade: calm ? 0 : 200, swipe: calm ? 0 : 300, easing: { fade: "ease", swipe: "ease" } }}
        />
      </figure>
    );
  },
});
