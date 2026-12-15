/**
 * A comment body is Markdown, but people and agents write `<vault root>` or
 * `<YYYY-MM-DD>` as placeholders, and a Markdown renderer reads those as HTML
 * tags and drops them. Before a body is rendered, every `<` outside code
 * becomes `&lt;`, so it shows as typed. Kept as they are: `<` in code spans
 * and fenced code (shown literally already), a `<` escaped with a backslash,
 * and an autolink (`<https://…>`, `<mailto:…>`, `<name@host>`). Links,
 * wikilinks, embeds and emphasis are untouched. Render-time only: the file
 * keeps what was typed. Pure; no Obsidian imports.
 */
import { codeRanges, inCode } from "./code-spans";

/** `<scheme:…>` or `<name@host>` with no space inside: CommonMark's autolinks. */
const AUTOLINK_RE = /^<(?:[A-Za-z][A-Za-z0-9+.-]{1,31}:[^\s<>]*|[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?)*)>/;

function escapedByBackslash(text: string, at: number): boolean {
  let n = 0;
  for (let i = at - 1; i >= 0 && text[i] === "\\"; i--) n++;
  return n % 2 === 1;
}

/** `markdown` with each `<` outside code, not escaped and not opening an autolink, written as `&lt;`. */
export function literalAngleBrackets(markdown: string): string {
  if (!markdown.includes("<")) return markdown;
  const ranges = codeRanges(markdown);
  let out = "";
  let from = 0;
  for (let i = markdown.indexOf("<"); i !== -1; i = markdown.indexOf("<", i + 1)) {
    if (inCode(ranges, i) || escapedByBackslash(markdown, i)) continue;
    if (AUTOLINK_RE.test(markdown.slice(i, i + 2048))) continue;
    out += markdown.slice(from, i) + "&lt;";
    from = i + 1;
  }
  return out + markdown.slice(from);
}
