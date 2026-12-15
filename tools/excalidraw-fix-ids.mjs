#!/usr/bin/env node
/**
 * excalidraw-fix-ids — give every element of an Obsidian Excalidraw drawing an
 * id the Excalidraw plugin can pair with its saved line.
 *
 * The plugin pairs a line in a drawing's "Text Elements" section (and in
 * "Element Links") with its element only when the line ends in `^` plus exactly
 * 8 characters. A drawing written by a script with shorter ids opens from its
 * JSON while nothing in it pairs; the first element with a normal id (a VF
 * Comments bubble, or any text typed in Excalidraw) then swallows every
 * unpaired line above it, and the drawing reopens with one long text.
 *
 * This renames each element id that is not 8 characters to a fresh, unique
 * 8-character one, everywhere the id appears: the element, containerId,
 * boundElements, frameId, arrow bindings, and the Text Elements and Element
 * Links lines. The drawing is written back as plain JSON (the plugin compresses
 * it again on its next save if that setting is on). Group ids are not element
 * ids and are left alone.
 *
 * Usage:  node tools/excalidraw-fix-ids.mjs [--apply] FILE...
 *   Without --apply it only reports what it would rename.
 */

import { readFileSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import LZString from "lz-string";

const PAIRABLE_ID_LENGTH = 8;
const ID_ALPHABET =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-";
const COMPRESSED = /```compressed-json\n([\s\S]*?)\n```/;
const PLAIN = /```json\n([\s\S]*?)\n```/;

function freshId(taken) {
  for (;;) {
    const bytes = randomBytes(PAIRABLE_ID_LENGTH);
    let id = "";
    for (const b of bytes) id += ID_ALPHABET[b % ID_ALPHABET.length];
    if (!taken.has(id)) {
      taken.add(id);
      return id;
    }
  }
}

function readScene(text) {
  let m = text.match(COMPRESSED);
  if (m) {
    const json = LZString.decompressFromBase64(m[1].replace(/\s+/g, ""));
    if (!json) throw new Error("compressed drawing did not decompress");
    return { scene: JSON.parse(json), block: m[0], compressed: true };
  }
  m = text.match(PLAIN);
  if (m) return { scene: JSON.parse(m[1]), block: m[0], compressed: false };
  throw new Error("no ```json or ```compressed-json drawing block");
}

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export function fixIds(text) {
  const { scene, block, compressed } = readScene(text);
  const elements = scene.elements ?? [];
  const taken = new Set(elements.map((e) => e.id));
  const map = new Map();
  for (const e of elements)
    if (typeof e.id === "string" && e.id.length !== PAIRABLE_ID_LENGTH)
      map.set(e.id, freshId(taken));
  if (map.size === 0) return { changed: false, renamed: 0, compressed };

  const to = (id) => (id != null && map.has(id) ? map.get(id) : id);
  for (const e of elements) {
    e.id = to(e.id);
    if ("containerId" in e) e.containerId = to(e.containerId);
    if ("frameId" in e) e.frameId = to(e.frameId);
    if (Array.isArray(e.boundElements))
      for (const b of e.boundElements) if (b && b.id) b.id = to(b.id);
    for (const k of ["startBinding", "endBinding"])
      if (e[k] && e[k].elementId) e[k].elementId = to(e[k].elementId);
  }

  const head = text.slice(0, text.indexOf(block));
  const tail = text.slice(text.indexOf(block) + block.length);
  let fixedHead = head;
  for (const [from, into] of map) {
    // Text Elements: "<text> ^<id>" at the end of a line.
    fixedHead = fixedHead.replace(
      new RegExp(`(\\s)\\^${escape(from)}(?=\\n|$)`, "g"),
      `$1^${into}`,
    );
    // Element Links: "<id>: <link>" at the start of a line.
    fixedHead = fixedHead.replace(
      new RegExp(`^${escape(from)}:`, "gm"),
      `${into}:`,
    );
  }
  const newBlock = "```json\n" + JSON.stringify(scene, null, "\t") + "\n```";
  return {
    changed: true,
    renamed: map.size,
    compressed,
    text: fixedHead + newBlock + tail,
  };
}

function main(argv) {
  const apply = argv.includes("--apply");
  const files = argv.filter((a) => a !== "--apply");
  if (files.length === 0) {
    console.error("usage: excalidraw-fix-ids.mjs [--apply] FILE...");
    process.exit(2);
  }
  let failed = 0;
  for (const file of files) {
    try {
      const result = fixIds(readFileSync(file, "utf8"));
      if (!result.changed) {
        console.log(`ok       ${file}`);
        continue;
      }
      const note = `${result.renamed} id(s)${result.compressed ? ", was compressed" : ""}`;
      if (apply) {
        writeFileSync(file, result.text);
        console.log(`renamed  ${file}  (${note})`);
      } else console.log(`would    ${file}  (${note})`);
    } catch (err) {
      failed++;
      console.error(`FAILED   ${file}: ${err.message}`);
    }
  }
  if (!apply) console.log("dry run; pass --apply to write");
  process.exit(failed ? 1 : 0);
}

if (import.meta.url === `file://${process.argv[1]}`)
  main(process.argv.slice(2));
