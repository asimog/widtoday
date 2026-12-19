import type { DetailedHTMLProps, HTMLAttributes } from "react";

/** The paper pieces decoupage draws. */
type Piece = DetailedHTMLProps<HTMLAttributes<HTMLElement>, HTMLElement> & {
  class?: string; at?: string; kind?: string; color?: string; frame?: string; caption?: string; material?: string; edges?: string;
  tilt?: number | string; loose?: boolean; tearable?: boolean;
};
declare module "react" {
  // The only way React allows new element names to be described.
  namespace JSX {
    interface IntrinsicElements {
      "dc-photo": Piece; "dc-tape": Piece; "dc-note": Piece; "dc-pin": Piece; "dc-paper": Piece; "dc-ticket": Piece;
    }
  }
}
