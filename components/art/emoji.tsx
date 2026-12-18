import type { CSSProperties } from "react";

/**
 * A picture made of one to three Fluent emoji (Microsoft, MIT) on a soft colour. Used where a thing
 * should be recognised at a glance: Explore, the cards that start something, and the headers of the
 * sides of family life. People and stories stay drawn with anidoodle.
 */
export function EmojiArt({ emoji, colour, className }: { emoji: readonly string[]; colour?: string; className?: string }) {
  const shown = emoji.slice(0, 3);
  return (
    <span className={`wt-emoji-art${className ? ` ${className}` : ""}`} style={colour ? ({ "--art": colour } as CSSProperties) : undefined} data-count={shown.length} aria-hidden>
      {shown.map((each, index) => (
        // eslint-disable-next-line @next/next/no-img-element -- Our own small SVG drawings, the same for everyone.
        <img key={index} src={`/art/${encodeURIComponent(each)}`} alt="" draggable={false} />
      ))}
    </span>
  );
}
