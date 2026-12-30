const NAMED: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: "\u00a0",
  hellip: "…",
  ndash: "–",
  mdash: "—",
  lsquo: "‘",
  rsquo: "’",
  ldquo: "“",
  rdquo: "”",
  eacute: "é",
  aring: "å",
  Aring: "Å",
  auml: "ä",
  Auml: "Ä",
  ouml: "ö",
  Ouml: "Ö",
  uuml: "ü",
};

/** Decodes the HTML entities that sites put in titles, e.g. "&#038;" → "&". */
export function decodeHtml(text: string): string {
  return text.replace(
    /&(#x[0-9a-f]+|#\d+|[a-z]+);/gi,
    (entity, code: string) => {
      if (code.startsWith("#")) {
        const point =
          code[1]?.toLowerCase() === "x"
            ? parseInt(code.slice(2), 16)
            : parseInt(code.slice(1), 10);
        return point > 0 && point <= 0x10ffff
          ? String.fromCodePoint(point)
          : entity;
      }
      return NAMED[code] ?? NAMED[code.toLowerCase()] ?? entity;
    },
  );
}

/** Tags that end a block of text; others (strong, a, em) sit inside words. */
const BLOCK =
  /<\/?(p|br|div|li|ul|ol|h[1-6]|tr|td|blockquote|section)\b[^>]*>/gi;

/**
 * A venue's HTML as plain text, for the language model: no tags or scripts,
 * entities decoded, spaces collapsed, and cut at a word after `max`
 * characters so a request stays small.
 */
export function htmlToText(html: string, max = 3000): string {
  const text = decodeHtml(
    html
      .replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, " ")
      .replace(BLOCK, " ")
      .replace(/<[^>]*>/g, ""),
  )
    .replace(/\s+/g, " ")
    .trim();
  if (text.length <= max) return text;
  const space = text.slice(0, max + 1).lastIndexOf(" ");
  return `${text.slice(0, space > 0 ? space : max).trimEnd()}…`;
}
