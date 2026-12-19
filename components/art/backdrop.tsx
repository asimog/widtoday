/**
 * Two quiet backgrounds from the same hand as the drawings. Neither loads anything, neither moves
 * under `prefers-reduced-motion`, and both stay behind the words: they are only for the front door,
 * an empty Home, and an `Empty` card. Never behind a form or a paragraph.
 */

export type BackdropKind = "aurora" | "grain";
export type BackdropTone = "warm" | "cool" | "green" | "rose";

export function Backdrop({ kind, tone = "warm", className }: { kind: BackdropKind; tone?: BackdropTone; className?: string }) {
  return (
    <span aria-hidden className={`wt-backdrop${className ? ` ${className}` : ""}`} data-backdrop={kind} data-tone={tone}>
      {kind === "grain" && (
        <svg className="wt-backdrop-grain" focusable="false">
          <filter id="wt-backdrop-grain">
            <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" stitchTiles="stitch" />
            <feColorMatrix type="saturate" values="0" />
          </filter>
          <rect width="100%" height="100%" filter="url(#wt-backdrop-grain)" />
        </svg>
      )}
    </span>
  );
}
