/**
 * HTML-to-plain-text extraction for bank email parsing and
 * strict allowlist HTML sanitization for raw email inspection.
 */

const NAMED_ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  mdash: "\u2014",
  ndash: "\u2013",
};

const DROP_WITH_CONTENT_TAGS = [
  "script",
  "style",
  "iframe",
  "object",
  "embed",
  "svg",
  "form",
  "noscript",
  "head",
  "template",
];

const SAFE_DISPLAY_TAGS = new Set([
  "div",
  "p",
  "br",
  "span",
  "b",
  "strong",
  "i",
  "em",
  "table",
  "thead",
  "tbody",
  "tr",
  "td",
  "th",
  "ul",
  "ol",
  "li",
]);

function decodeHtmlEntities(value: string): string {
  return value.replace(/&(#x[0-9a-fA-F]+|#\d+|[a-zA-Z]+);/g, (full, entity: string) => {
    if (entity.startsWith("#x") || entity.startsWith("#X")) {
      const code = Number.parseInt(entity.slice(2), 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : full;
    }
    if (entity.startsWith("#")) {
      const code = Number.parseInt(entity.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : full;
    }
    const lower = entity.toLowerCase();
    return lower in NAMED_ENTITIES ? NAMED_ENTITIES[lower] : full;
  });
}

function escapeHtmlText(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function stripDangerousBlocks(input: string): string {
  let cleaned = input.replace(/<!--[\s\S]*?-->/g, "");
  for (const tag of DROP_WITH_CONTENT_TAGS) {
    const blockRegex = new RegExp(`<${tag}\\b[^>]*>[\\s\\S]*?<\\/${tag}\\s*>`, "gi");
    const selfClosingRegex = new RegExp(`<${tag}\\b[^>]*\\/?>`, "gi");
    cleaned = cleaned.replace(blockRegex, "").replace(selfClosingRegex, "");
  }
  return cleaned;
}

export function looksLikeHtml(body: string, contentType?: string): boolean {
  if (contentType && contentType.toLowerCase().includes("html")) {
    return true;
  }
  return /<\s*(?:html|body|div|p|br|table|tr|td)\b/i.test(body);
}

export function htmlToPlainText(input: string): string {
  const normalized = stripDangerousBlocks(input.replace(/\r\n/g, "\n").replace(/\r/g, "\n"));
  const withLineBreaks = normalized
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/?(?:div|p|tr|li|h[1-6]|table|thead|tbody)\b[^>]*>/gi, "\n");
  const stripped = withLineBreaks.replace(/<[^>]+>/g, "");
  const decoded = decodeHtmlEntities(stripped);
  return decoded
    .split("\n")
    .map((line) => line.replace(/[ \t]+/g, " ").trimEnd())
    .join("\n")
    .trim();
}

/**
 * Produces attribute-free HTML limited strictly to basic layout tags so
 * raw email notifications can be viewed safely in the officer drawer.
 */
export function sanitizeEmailHtml(input: string): string {
  const withoutDangerous = stripDangerousBlocks(
    input.replace(/\r\n/g, "\n").replace(/\r/g, "\n")
  );
  const tokenRegex = /<\/?([a-zA-Z][a-zA-Z0-9]*)\b[^>]*>/g;
  const output: string[] = [];
  let lastIndex = 0;

  for (const match of withoutDangerous.matchAll(tokenRegex)) {
    const index = match.index ?? 0;
    if (index > lastIndex) {
      output.push(escapeHtmlText(withoutDangerous.slice(lastIndex, index)));
    }

    const fullTag = match[0];
    const tagName = match[1].toLowerCase();
    const isClosing = fullTag.startsWith("</");

    if (SAFE_DISPLAY_TAGS.has(tagName)) {
      if (tagName === "br") {
        output.push("<br>");
      } else {
        output.push(isClosing ? `</${tagName}>` : `<${tagName}>`);
      }
    }

    lastIndex = index + fullTag.length;
  }

  if (lastIndex < withoutDangerous.length) {
    output.push(escapeHtmlText(withoutDangerous.slice(lastIndex)));
  }

  return output.join("");
}
