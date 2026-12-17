import icons from "@iconify-json/fluent-emoji-flat/icons.json";
import characters from "@iconify-json/fluent-emoji-flat/chars.json";

/**
 * Small drawings of things, from Microsoft's Fluent emoji (MIT), by their emoji or their name. They
 * are the same for everyone and say nothing about anyone, so a browser may keep them.
 */
const drawings = icons.icons as Record<string, { body: string }>;
const aliases = (icons as { aliases?: Record<string, { parent: string }> }).aliases ?? {};
const byCharacter = characters as Record<string, string>;

function find(name: string) {
  const codes = [...name].map((letter) => letter.codePointAt(0)!.toString(16));
  const plain = codes.filter((code) => code !== "fe0f").join("-");
  const word = name.trim().toLowerCase().replace(/[\s_]+/g, "-");
  const options = [byCharacter[codes.join("-")], byCharacter[plain], byCharacter[`${plain}-fe0f`], word, `${word}-face`, `${word}-head`, word.replace(/s$/, "")];
  for (const option of options) {
    const found = option && (Object.hasOwn(drawings, option) ? drawings[option] : drawings[aliases[option]?.parent ?? ""]);
    if (found) return found.body;
  }
  return null;
}

export async function GET(_: Request, { params }: { params: Promise<{ name: string }> }) {
  const body = find(decodeURIComponent((await params).name).slice(0, 60));
  if (!body) return new Response(null, { status: 404 });
  return new Response(`<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 32 32">${body}</svg>`, {
    headers: { "content-type": "image/svg+xml", "cache-control": "public, max-age=31536000, immutable", "content-security-policy": "default-src 'none'" },
  });
}
