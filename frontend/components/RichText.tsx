import { cleanAndRepairText } from "@/app/lib/encodingUtils";

const ALLOWED_TAGS = new Set([
  "b",
  "strong",
  "i",
  "em",
  "u",
  "br",
  "p",
  "div",
  "span",
  "ul",
  "ol",
  "li",
  "h2",
  "h3",
  "h4",
  "blockquote",
]);

const ALLOWED_STYLES = new Set([
  "color",
  "font-size",
  "font-style",
  "font-weight",
  "text-align",
  "text-decoration",
  "text-decoration-line",
]);

function normalizeVisibleText(value: string) {
  return cleanAndRepairText(value);
}

function escapeHtml(value: string) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function sanitizeColor(value: string) {
  const color = value.trim().toLowerCase();
  if (/^#[0-9a-f]{3}([0-9a-f]{3})?$/i.test(color)) return color;
  const rgbMatch = color.match(/^rgba?\(([^)]+)\)$/i);
  if (!rgbMatch) return "";
  const parts = rgbMatch[1].split(",").map((part) => part.trim());
  if (![3, 4].includes(parts.length)) return "";
  const [r, g, b, a] = parts;
  const validChannel = (part: string) => /^\d{1,3}$/.test(part) && Number(part) >= 0 && Number(part) <= 255;
  const validAlpha = (part: string | undefined) => part === undefined || (/^(0|1|0?\.\d+)$/.test(part) && Number(part) >= 0 && Number(part) <= 1);
  if (!validChannel(r) || !validChannel(g) || !validChannel(b) || !validAlpha(a)) return "";
  return parts.length === 4 ? `rgba(${r}, ${g}, ${b}, ${a})` : `rgb(${r}, ${g}, ${b})`;
}

function sanitizeStyle(value: string) {
  return value
    .split(";")
    .map((chunk) => chunk.trim())
    .filter(Boolean)
    .map((chunk) => {
      const [rawName, ...rawValueParts] = chunk.split(":");
      const name = String(rawName ?? "").trim().toLowerCase();
      const styleValue = rawValueParts.join(":").trim().toLowerCase();
      if (!ALLOWED_STYLES.has(name)) return "";
      if (name === "color") {
        const safeColor = sanitizeColor(styleValue);
        return safeColor ? `${name}: ${safeColor}` : "";
      }
      if (name === "font-size" && !/^(12|14|16|18|20|24|28|32)px$/.test(styleValue)) return "";
      if (name === "font-style" && !/^(normal|italic)$/.test(styleValue)) return "";
      if (name === "font-weight" && !/^(normal|bold|[1-9]00)$/.test(styleValue)) return "";
      if (name === "text-align" && !/^(left|center|right|justify)$/.test(styleValue)) return "";
      if (["text-decoration", "text-decoration-line"].includes(name) && !/^(none|underline)$/.test(styleValue)) return "";
      return `${name}: ${styleValue}`;
    })
    .filter(Boolean)
    .join("; ");
}

export function sanitizeRichText(value: string) {
  let input = normalizeVisibleText(String(value ?? ""));
  input = input
    .replace(/\*\*([^*\n]+)\*\*/g, '<strong style="color: #000000; font-weight: 700;">$1</strong>')
    .replace(/__([^_\n]+)__/g, '<strong style="color: #000000; font-weight: 700;">$1</strong>');

  if (!/<\/?[a-z][\s\S]*>/i.test(input)) return escapeHtml(input).replace(/\n/g, "<br />");

  const sanitizeTag = (tag: string) => {
    const isClosing = /^<\//.test(tag);
    const tagMatch = tag.match(/^<\/?\s*([a-z0-9]+)/i);
    const tagName = tagMatch?.[1]?.toLowerCase() ?? "";
    if (!ALLOWED_TAGS.has(tagName)) return "";
    if (isClosing) return `</${tagName}>`;
    if (tagName === "br") return "<br />";

    const styleMatch = tag.match(/\sstyle\s*=\s*("([^"]*)"|'([^']*)')/i);
    let safeStyle = sanitizeStyle(styleMatch?.[2] ?? styleMatch?.[3] ?? "");
    if (tagName === "strong" || tagName === "b") {
      const hasColor = /\bcolor\s*:/i.test(safeStyle);
      const hasWeight = /\bfont-weight\s*:/i.test(safeStyle);
      const additions: string[] = [];
      if (!hasColor) additions.push("color: #000000");
      if (!hasWeight) additions.push("font-weight: 700");
      if (additions.length) {
        safeStyle = safeStyle ? `${safeStyle}; ${additions.join("; ")}` : additions.join("; ");
      }
    }
    return safeStyle ? `<${tagName} style="${safeStyle}">` : `<${tagName}>`;
  };
  // Rebuild only allowlisted tags. Escape stray angle brackets in the text between
  // tokens so removing an invalid tag cannot create a new executable tag.
  const escapeText = (text: string) => text.replace(/</g, "&lt;").replace(/>/g, "&gt;");
  let output = "", cursor = 0;
  for (const match of input.matchAll(/<\/?[^>]+>/g)) {
    const index = match.index ?? cursor;
    output += escapeText(input.slice(cursor, index)) + sanitizeTag(match[0]);
    cursor = index + match[0].length;
  }
  return output + escapeText(input.slice(cursor));
}

export default function RichText({ value, className = "" }: { value?: string | null; className?: string }) {
  const html = sanitizeRichText(String(value ?? ""));
  if (!String(value ?? "").trim()) return null;
  return <div className={`rich-text-content ${className}`} dangerouslySetInnerHTML={{ __html: html }} />;
}
