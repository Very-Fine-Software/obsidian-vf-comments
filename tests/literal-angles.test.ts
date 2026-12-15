import { test } from "node:test";
import assert from "node:assert/strict";
import { literalAngleBrackets } from "../src/core/literal-angles";

test("a placeholder in angle brackets is shown as typed", () => {
  assert.equal(
    literalAngleBrackets('"<vault root>"/ [vfcomments]'),
    '"&lt;vault root>"/ [vfcomments]',
  );
  assert.equal(literalAngleBrackets("<br> and <span>x</span>"), "&lt;br> and &lt;span>x&lt;/span>");
});

test("code spans and fenced code keep their angle brackets", () => {
  assert.equal(literalAngleBrackets("use `<id>` here <id>"), "use `<id>` here &lt;id>");
  const fenced = "```\n<div>\n```\nthen <div>";
  assert.equal(literalAngleBrackets(fenced), "```\n<div>\n```\nthen &lt;div>");
});

test("autolinks and backslash escapes are kept", () => {
  assert.equal(literalAngleBrackets("see <https://example.com/a?b=1>"), "see <https://example.com/a?b=1>");
  assert.equal(literalAngleBrackets("mail <a@example.com>"), "mail <a@example.com>");
  assert.equal(literalAngleBrackets("\\<kept>"), "\\<kept>");
  assert.equal(literalAngleBrackets("\\\\<x>"), "\\\\&lt;x>");
});

test("links, wikilinks, embeds and text without < are unchanged", () => {
  const md = "**bold** [a](b.md) [[note]] ![[img.png]] \\[Dropdown\\] 2 > 1";
  assert.equal(literalAngleBrackets(md), md);
});
