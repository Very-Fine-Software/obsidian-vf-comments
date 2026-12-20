/**
 * Which cell of a Markdown table an offset is in. Live Preview draws a table
 * as one widget over its whole source, so the editor can only scroll to the
 * widget's top; the cell found here is what the jump then scrolls to.
 * Pure; no Obsidian imports.
 */

/** A cell as drawn: the row (0 is the header; the delimiter row is not drawn) and the column. */
export interface TableCellPlace {
  row: number;
  column: number;
}

/** A delimiter row: cells of dashes with optional colons, at least one pipe or a lone dash run. */
const DELIMITER_CELL_RE = /^\s*:?-+:?\s*$/;

/** The start and end (exclusive of the newline) of the line holding `offset`. */
function lineBounds(text: string, offset: number): { start: number; end: number } {
  const start = text.lastIndexOf("\n", offset - 1) + 1;
  const nl = text.indexOf("\n", offset);
  return { start, end: nl === -1 ? text.length : nl };
}

/** The offsets of the pipes on a line that split cells: not escaped by an odd run of backslashes. */
function cellPipes(line: string): number[] {
  const out: number[] = [];
  for (let i = 0; i < line.length; i++) {
    if (line[i] !== "|") continue;
    let slashes = 0;
    for (let j = i - 1; j >= 0 && line[j] === "\\"; j--) slashes++;
    if (slashes % 2 === 0) out.push(i);
  }
  return out;
}

/** True when the line starts with a cell-splitting pipe (after leading spaces). */
function hasLeadingPipe(line: string, pipes: number[]): boolean {
  return pipes.length > 0 && line.slice(0, pipes[0]).trim() === "";
}

/** The line's cells' texts, with any leading and trailing pipe dropped. */
function cellsOf(line: string): string[] {
  const pipes = cellPipes(line);
  if (pipes.length === 0) return [line];
  const bounds = [-1, ...pipes, line.length];
  const cells: string[] = [];
  for (let i = 0; i + 1 < bounds.length; i++) cells.push(line.slice(bounds[i] + 1, bounds[i + 1]));
  if (hasLeadingPipe(line, pipes)) cells.shift();
  if (cells.length > 1 && cells[cells.length - 1].trim() === "") cells.pop();
  return cells;
}

/** True for a table's delimiter row (`| --- | :-: |`): at least one pipe, every cell dashes. */
function isDelimiterRow(line: string): boolean {
  if (cellPipes(line).length === 0) return false;
  const cells = cellsOf(line);
  return cells.length > 0 && cells.every((c) => DELIMITER_CELL_RE.test(c));
}

/**
 * The table cell `offset` falls in, or null when it is not in a table row
 * (outside any table, or on the delimiter row, which is not drawn). A table
 * is a header row, then a delimiter row, then body rows up to the first blank
 * line. Columns are counted by unescaped pipes, as GitHub-flavoured Markdown
 * splits them; a leading pipe opens no column.
 */
export function tableCellAt(text: string, offset: number): TableCellPlace | null {
  if (offset < 0 || offset > text.length) return null;
  const here = lineBounds(text, offset);
  const lineText = text.slice(here.start, here.end);
  if (lineText.trim() === "" || isDelimiterRow(lineText)) return null;
  const place = (row: number): TableCellPlace => {
    const pipes = cellPipes(lineText);
    const at = offset - here.start;
    const before = pipes.filter((p) => p < at).length;
    const column = hasLeadingPipe(lineText, pipes) ? Math.max(0, before - 1) : before;
    return { row, column };
  };
  // The header row: the line below is the delimiter.
  if (here.end < text.length) {
    const below = lineBounds(text, here.end + 1);
    if (cellPipes(lineText).length > 0 && isDelimiterRow(text.slice(below.start, below.end)))
      return place(0);
  }
  // A body row: walk up the block (to a blank line or the top) to the delimiter row.
  for (let start = here.start, row = 1; start > 0; row++) {
    const line = lineBounds(text, start - 1);
    const content = text.slice(line.start, line.end);
    if (content.trim() === "") return null;
    if (isDelimiterRow(content)) {
      if (line.start === 0) return null;
      const header = lineBounds(text, line.start - 1);
      if (cellPipes(text.slice(header.start, header.end)).length === 0) return null;
      return place(row);
    }
    start = line.start;
  }
  return null;
}
