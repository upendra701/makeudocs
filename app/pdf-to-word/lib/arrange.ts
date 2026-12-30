import { findColumns, groupRows } from "./findColumns";
import type { TextRow } from "./findColumns";
import { contains, findObjects, itemCenter } from "./findTables";
import type { Table, TableCell } from "./findTables";
import { luminance } from "./readPage";
import type { Box, PageContent, RotatedText, TextItem, TextStyle } from "./readPage";

/** Stands for the current page number inside header and footer text. */
export const PAGE_NUMBER = "\uE000";

export type Picture = Box & {
  pageIndex: number;
  /** Set for plain coloured areas instead of a part of the page. */
  color?: string;
  withoutText?: boolean;
  rotatedText?: RotatedText;
};

export type Run = TextStyle & {
  text: string;
  position: "normal" | "superscript" | "subscript";
  rtl: boolean;
};

export type ParagraphBlock = {
  kind: "paragraph";
  runs: Run[];
  align: "left" | "center" | "right" | "both";
  /** Distances in points from the edges of the text area. */
  left: number;
  right: number;
  firstLine: number;
  before: number;
  /** Distance between two lines in points. */
  lineHeight: number;
  size: number;
  tabs: { position: number; align: "left" | "right"; dots: boolean }[];
  list: { type: "bullet"; char: string } | { type: "number"; value: number; end: string } | null;
  heading: number;
  rtl: boolean;
  borderBottom: string | null;
  picture: Picture | null;
  /** Pictures placed at a fixed position on the page. */
  floating: {
    picture: Picture;
    behind: boolean;
    /** Space between the picture and the text that flows around it. */
    wrap?: number;
  }[];
  breakBefore: "page" | "column" | null;
};

export type TableBlock = {
  kind: "table";
  table: Table;
  left: number;
  before: number;
  cells: { cell: TableCell; blocks: Block[] }[];
  breakBefore: "page" | "column" | null;
};

export type Block = ParagraphBlock | TableBlock;

export type Section = {
  width: number;
  height: number;
  margins: { left: number; right: number; top: number; bottom: number };
  startsPage: boolean;
  columns: { width: number; space: number }[];
  blocks: Block[];
};

export type WordDocument = {
  sections: Section[];
  header: Block[];
  footer: Block[];
  headerTop: number;
  footerBottom: number;
  /** True when the first page has no header or footer. */
  plainFirstPage: boolean;
  firstPageNumber: number;
  font: string;
  size: number;
};

type Line = TextRow & { x0: number; x1: number; text: string };

type Flow = {
  x0: number;
  x1: number;
  top: number;
  pageIndex: number;
  inCell: boolean;
};

type Context = {
  bodySize: number;
  bodyFont: string;
  headingSizes: number[];
  words: Set<string>;
};

const DESCENT = 0.25;
const roundSize = (size: number) => Math.max(1, Math.round(size * 2) / 2);

const median = (values: number[]) =>
  [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)] ?? 0;

const BULLETS = /^([•◦▪‣·●○■□➢➤✓✔❖♦\u2043\uF0B7\uF0A7\uF0D8\uF0FC\uF076\uF0A8])\s*/;
const TEXT_BULLETS = /^([-–—*o§Ø])(\s+|$)/;
const NUMBER = /^(\d{1,3})([.)])(\s+|$)/;
const LETTER = /^(\(?([a-z]|[ivx]{1,5}|\d{1,2})[.)])(\s+|$)/i;
const LEADER = /\s*(?:[.·…_]\s?){5,}\s*/;

function toLine(row: TextRow): Line {
  return {
    ...row,
    x0: Math.min(...row.items.map((item) => item.x0)),
    x1: Math.max(...row.items.map((item) => item.x1)),
    text: row.items.map((item) => item.text).join(" ").trim(),
  };
}

const hasWideGap = (line: Line) =>
  line.items.some(
    (item, index) =>
      index > 0 && item.x0 - line.items[index - 1].x1 > line.size * 2
  );

type Marker = {
  list: ParagraphBlock["list"];
  /** Number of characters to remove from the start of the line. */
  length: number;
  textX: number;
};

function findMarker(line: Line): Marker | null {
  const [first, second] = line.items;
  const text = first.text;
  const alone = first.text.trim().length <= 3 && second;
  const gap = alone ? second.x0 - first.x1 : 0;
  const estimate = (length: number) =>
    alone
      ? second.x0
      : first.x0 + ((first.x1 - first.x0) * length) / Math.max(1, text.length);

  const bullet = text.match(BULLETS);
  if (bullet && (second || text.length > bullet[0].length)) {
    return {
      list: { type: "bullet", char: bullet[1] },
      length: bullet[0].length,
      textX: estimate(bullet[0].length),
    };
  }

  const plain = text.match(TEXT_BULLETS);
  if (plain && alone && gap > line.size * 0.4 && gap < line.size * 4) {
    return {
      list: { type: "bullet", char: plain[1] },
      length: text.length,
      textX: second.x0,
    };
  }

  const number = text.match(NUMBER);
  if (number && (second || text.length > number[0].length)) {
    return {
      list: { type: "number", value: Number(number[1]), end: number[2] },
      length: number[0].length,
      textX: estimate(number[0].length),
    };
  }

  // Letters and roman numerals stay as typed text, so they are never renumbered.
  if (LETTER.test(text) && alone && gap > line.size * 0.4) {
    return { list: null, length: 0, textX: second.x0 };
  }

  return null;
}

/** Joins a line to the text before it, handling words split with a hyphen. */
function joinLines(runs: Run[], next: Run[], words: Set<string>) {
  const last = runs[runs.length - 1];
  const first = next[0];
  if (!last || !first) return runs.push(...next);

  const start = last.text.match(/(\p{L}+)[-\u00AD]$/u);
  const end = first.text.match(/^(\p{Ll}+)/u);

  if (start && end) {
    const keepsHyphen =
      words.has(`${start[1]}-${end[1]}`.toLowerCase()) &&
      !words.has(`${start[1]}${end[1]}`.toLowerCase());
    if (!keepsHyphen) last.text = last.text.slice(0, -1);
  } else if (
    !/\s$/.test(last.text) &&
    // "2020-" and "21" belong together, but " - " is a dash.
    !(/[\p{L}\d]-$/u.test(last.text) && /^[\p{L}\d]/u.test(first.text)) &&
    // Chinese and Japanese are written without spaces.
    !(/[\u3000-\u9FFF]$/.test(last.text) && /^[\u3000-\u9FFF]/.test(first.text))
  ) {
    last.text += " ";
  }

  runs.push(...next);
}

const sameStyle = (a: Run, b: Run) =>
  a.font === b.font &&
  a.size === b.size &&
  a.bold === b.bold &&
  a.italic === b.italic &&
  a.color === b.color &&
  a.underline === b.underline &&
  a.link === b.link &&
  a.shade === b.shade &&
  a.position === b.position &&
  a.rtl === b.rtl;

function mergeRuns(runs: Run[]): Run[] {
  const merged: Run[] = [];
  for (const run of runs) {
    const last = merged[merged.length - 1];
    if (last && (sameStyle(last, run) || !run.text.trim())) last.text += run.text;
    else merged.push({ ...run });
  }
  for (const run of merged) run.text = run.text.replace(/ {2,}/g, " ");
  return merged;
}

function makeRuns(line: Line, context: Context, onTab?: (item: TextItem) => void): Run[] {
  const rtl = isRtl(line);
  const items = rtl ? [...line.items].reverse() : line.items;
  const runs: Run[] = [];
  let previous: TextItem | null = null;

  for (const item of items) {
    const small = item.size < line.size * 0.85;
    const shift = line.baseline - item.baseline;
    const position =
      small && shift > line.size * 0.12
        ? "superscript"
        : small && shift < -line.size * 0.05
          ? "subscript"
          : "normal";

    let text = item.text;
    if (previous) {
      const gap = rtl ? previous.x0 - item.x1 : item.x0 - previous.x1;
      const last = runs[runs.length - 1];
      if (gap > line.size * 2 && !rtl) {
        last.text = `${last.text.trimEnd()}\t`;
        text = text.trimStart();
        onTab?.(item);
      } else if (gap > line.size * 0.15 && !/\s$/.test(last.text) && !/^\s/.test(text)) {
        last.text += " ";
      }
    }

    runs.push({
      text,
      font: item.font || context.bodyFont,
      size: roundSize(position === "normal" ? item.size : line.size),
      bold: item.bold,
      italic: item.italic,
      color: item.color,
      underline: item.underline,
      link: item.link,
      shade: item.shade,
      position,
      rtl: item.rtl,
    });
    previous = item;
  }

  return runs;
}

const isRtl = (line: Line) =>
  line.items.filter((item) => item.rtl).length > line.items.length / 2;

const emptyParagraph = (context: Context): ParagraphBlock => ({
  kind: "paragraph",
  runs: [],
  align: "left",
  left: 0,
  right: 0,
  firstLine: 0,
  before: 0,
  lineHeight: context.bodySize * 1.2,
  size: context.bodySize,
  tabs: [],
  list: null,
  heading: 0,
  rtl: false,
  borderBottom: null,
  picture: null,
  floating: [],
  breakBefore: null,
});

/**
 * Finds where the text wraps for every line. This can be well before the edge
 * of the page, for example when the last page has text in one column only.
 */
function findWrapEdges(lines: Line[], flow: Flow): number[] {
  const edges = lines.map(() => flow.x1);

  for (let start = 0; start < lines.length; ) {
    let end = start + 1;
    while (
      end < lines.length &&
      Math.abs(lines[end].x0 - lines[start].x0) < 2 &&
      !hasWideGap(lines[end])
    ) {
      end++;
    }

    const block = lines.slice(start, end);
    const edge = Math.max(...block.map((line) => line.x1));
    const full = block.filter(
      (line) => line.x1 > edge - (edge - line.x0) * 0.15 && line.text.length > 25
    );
    if (block.length >= 4 && full.length >= block.length * 0.55) {
      edges.fill(edge, start, end);
    }
    start = end;
  }

  return edges;
}

/** Splits lines into paragraphs. */
function groupLines(lines: Line[], flow: Flow): Line[][] {
  const wrapEdges = findWrapEdges(lines, flow);
  const isFull = (index: number, share: number) =>
    lines[index].x1 >
    wrapEdges[index] - (wrapEdges[index] - flow.x0) * share;
  const gaps: number[] = [];
  for (let i = 1; i < lines.length; i++) {
    const gap = lines[i].baseline - lines[i - 1].baseline;
    if (
      Math.abs(lines[i].size - lines[i - 1].size) < 0.6 &&
      gap < lines[i].size * 2.6 &&
      isFull(i - 1, 0.15)
    ) {
      gaps.push(gap / lines[i].size);
    }
  }
  const usualGap = gaps.length > 1 ? median(gaps) : 1.35;
  const groups: Line[][] = [];

  for (const [index, line] of lines.entries()) {
    const group = groups[groups.length - 1];
    const previous = group?.[group.length - 1];
    if (!group || !previous) {
      groups.push([line]);
      continue;
    }

    const gap = line.baseline - previous.baseline;
    const first = group[0];
    const marker = findMarker(line);
    const firstMarker = findMarker(first);
    const previousIsFull = isFull(index - 1, 0.08);
    const startsList =
      marker &&
      (marker.list?.type !== "number" ||
        !previousIsFull ||
        !!firstMarker ||
        marker.list.value === 1);

    // Would the first word have fitted on the previous line?
    const word = line.text.split(/\s/)[0];
    const wordWidth =
      (line.x1 - line.x0) * (word.length / Math.max(1, line.text.length));
    const endedEarly =
      previous.x1 + line.size * 0.3 + wordWidth <
      wrapEdges[index - 1] - line.size * 0.8;
    const centered =
      previous.x0 - flow.x0 > line.size &&
      Math.abs(previous.x0 + previous.x1 - line.x0 - line.x1) < 4;
    const leftEdge = group.length > 1 ? group[1].x0 : (firstMarker?.textX ?? null);

    if (
      startsList ||
      hasWideGap(line) ||
      hasWideGap(previous) ||
      LEADER.test(previous.text) ||
      isRtl(line) !== isRtl(previous) ||
      Math.abs(line.size - previous.size) > previous.size * 0.08 ||
      gap > Math.max(usualGap * 1.2, 1.25) * line.size ||
      (endedEarly && !centered && !isRtl(line)) ||
      (leftEdge !== null && !centered && line.x0 > leftEdge + line.size * 0.6)
    ) {
      groups.push([line]);
    } else {
      group.push(line);
    }
  }

  return groups;
}

function makeParagraph(
  lines: Line[],
  flow: Flow,
  context: Context,
  previousAlign: ParagraphBlock["align"]
): ParagraphBlock {
  const paragraph = emptyParagraph(context);
  const [first] = lines;
  const last = lines[lines.length - 1];
  const width = flow.x1 - flow.x0;
  const size = median(lines.map((line) => line.size));
  const rtl = isRtl(first);
  const marker = rtl ? null : findMarker(first);

  paragraph.size = roundSize(size);
  paragraph.rtl = rtl;
  paragraph.lineHeight =
    lines.length > 1
      ? (last.baseline - first.baseline) / (lines.length - 1)
      : size * 1.2;

  // Alignment
  const lefts = lines.map((line) => line.x0);
  const rights = lines.map((line) => line.x1);
  const spread = (values: number[]) => Math.max(...values) - Math.min(...values);
  const inset = first.x0 - flow.x0;
  const isCentered = lines.every(
    (line) =>
      Math.abs(line.x0 - flow.x0 - (flow.x1 - line.x1)) < Math.max(5, width * 0.025)
  );

  if (!marker && !hasWideGap(first)) {
    if (isCentered && (lines.length > 1 ? spread(lefts) > 3 : inset > width * 0.06)) {
      paragraph.align = "center";
    } else if (
      flow.x1 - last.x1 < 3 &&
      spread(rights) < 2 &&
      inset > width * 0.2 &&
      (lines.length === 1 || spread(lefts) > 3)
    ) {
      paragraph.align = "right";
    }
  }
  if (paragraph.align === "left" && lines.length > 1) {
    const full = rights.slice(0, -1);
    const isJustified =
      full.length > 1
        ? spread(full) < 1.5
        : previousAlign === "both" && flow.x1 - full[0] < 2;
    if (isJustified) {
      paragraph.align = "both";
    }
  }
  if (rtl) paragraph.align = paragraph.align === "center" ? "center" : "left";

  // Indents
  const round = (value: number) => (Math.abs(value) < 2 ? 0 : value);
  if (paragraph.align === "left" || paragraph.align === "both") {
    if (!rtl) {
      const restX = marker
        ? marker.textX
        : lines.length > 1
          ? Math.min(...lefts.slice(1))
          : first.x0;
      paragraph.left = Math.max(0, round(restX - flow.x0));
      paragraph.firstLine = round(first.x0 - flow.x0 - paragraph.left);
      const rightSpace = flow.x1 - Math.max(...rights);
      if (lines.length > 1 && rightSpace > width * 0.12) {
        paragraph.right = rightSpace - size * 0.8;
      }
    }
  }

  // Text
  const sources = lines.map((line) => ({ ...line, items: [...line.items] }));
  if (marker?.list) {
    const [source] = sources;
    const text = source.items[0].text.slice(marker.length).trimStart();
    if (text) source.items[0] = { ...source.items[0], text };
    else source.items.shift();
    paragraph.list = marker.list;
  }

  const runs: Run[] = [];
  sources.forEach((line, index) => {
    if (!line.items.length) return;
    const next = makeRuns(line, context, (item) => {
      const segmentEnd = line.items
        .slice(line.items.indexOf(item))
        .reduce(
          (end, other) => (other.x0 - end > line.size * 2 ? end : Math.max(end, other.x1)),
          item.x1
        );
      const toRight = segmentEnd > flow.x1 - 4 && item.x0 > flow.x0 + width * 0.4;
      paragraph.tabs.push({
        position: (toRight ? flow.x1 : item.x0) - flow.x0,
        align: toRight ? "right" : "left",
        dots: false,
      });
    });
    if (!marker?.list && marker && index === 0 && next.length > 1) {
      next[0].text = `${next[0].text.trimEnd()}\t`;
    }
    joinLines(runs, next, context.words);
  });

  // Contents pages: replace rows of dots with a dotted tab.
  if (lines.length === 1 && LEADER.test(first.text) && /[\divxlc]+$/i.test(first.text)) {
    for (const run of runs) run.text = run.text.replace(LEADER, "\t");
    paragraph.tabs = [{ position: width, align: "right", dots: true }];
    let used = false;
    for (const run of runs) {
      run.text = run.text.replace(/\t+/g, () => (used ? "" : ((used = true), "\t")));
    }
  }

  paragraph.runs = mergeRuns(runs);
  if (paragraph.runs.length) {
    paragraph.runs[0].text = paragraph.runs[0].text.trimStart();
    const end = paragraph.runs[paragraph.runs.length - 1];
    end.text = end.text.trimEnd();
  }

  // Headings
  const length = first.text.length + (lines.length - 1) * 60;
  if (!flow.inCell && !rtl && length < 200 && lines.length <= 3) {
    const level = context.headingSizes.findIndex(
      (headingSize) => Math.abs(headingSize - paragraph.size) < 0.6
    );
    const isBold = paragraph.runs.every((run) => run.bold || !run.text.trim());
    if (level >= 0 && /\p{L}/u.test(first.text)) {
      paragraph.heading = level + 1;
    } else if (
      isBold &&
      lines.length === 1 &&
      paragraph.size >= context.bodySize &&
      paragraph.align !== "right" &&
      paragraph.list?.type !== "bullet" &&
      !hasWideGap(first) &&
      /\p{L}{2}/u.test(first.text) &&
      !/[.,:;]$/.test(first.text) &&
      first.text.length < 80
    ) {
      paragraph.heading = Math.min(4, context.headingSizes.length + 1);
    }
  }

  return paragraph;
}

/**
 * Checks if text flows around a picture. If so, the lines next to it are
 * moved to the usual edges, because Word makes room for the picture itself.
 */
function wrapLines(lines: Line[], picture: Box, flow: Flow): number | undefined {
  const near = lines.filter(
    (line) =>
      line.baseline > picture.y0 && line.baseline - line.size * 1.2 < picture.y1
  );
  const right = near.filter((line) => line.x0 >= picture.x1 - 2);
  const left = near.filter((line) => line.x1 <= picture.x0 + 2);

  if (right.length >= 3 && right.length === near.length) {
    const edge = Math.min(...right.map((line) => line.x0));
    const aligned = right.filter((line) => line.x0 - edge < 3);
    if (edge - picture.x1 > 30 || aligned.length < right.length * 0.6) return;
    for (const line of right) line.x0 -= edge - flow.x0;
    return Math.max(0, edge - picture.x1);
  }

  if (left.length >= 3 && left.length === near.length) {
    const edge = Math.max(...left.map((line) => line.x1));
    const full = left.filter((line) => line.x1 > edge - (edge - flow.x0) * 0.15);
    if (picture.x0 - edge > 30 || full.length < left.length * 0.6) return;
    for (const line of left) line.x1 += flow.x1 - edge;
    return Math.max(0, picture.x0 - edge);
  }
}

/** Arranges text and objects that follow each other from top to bottom. */
function arrangeFlow(
  items: TextItem[],
  objects: {
    tables: Table[];
    pictures: Box[];
    separators: (Box & { color: string })[];
  },
  flow: Flow,
  context: Context
): Block[] {
  const lines = groupRows(items).map(toLine);
  const isBeside = (picture: Box) =>
    lines.some(
      (line) =>
        line.baseline > picture.y0 + 2 &&
        line.baseline - line.size * 0.6 < picture.y1
    ) || picture.y1 - picture.y0 > 600;

  type Entry =
    | { type: "line"; y: number; line: Line }
    | { type: "table"; y: number; table: Table }
    | { type: "picture"; y: number; pictures: Box[] }
    | { type: "separator"; y: number; box: Box & { color: string } };

  const entries: Entry[] = [
    ...lines.map((line) => ({ type: "line" as const, y: line.baseline, line })),
    ...objects.tables.map((table) => ({
      type: "table" as const,
      y: table.y0 + 1,
      table,
    })),
    ...objects.separators.map((box) => ({
      type: "separator" as const,
      y: box.y0,
      box,
    })),
  ];

  const floating: { box: Box; behind: boolean; wrap?: number }[] = [];
  const inline: Box[] = [];
  for (const picture of objects.pictures) {
    if (!isBeside(picture)) {
      inline.push(picture);
      continue;
    }
    floating.push({
      box: picture,
      // Text on top of a picture has to stay readable.
      behind: items.some(
        (item) =>
          item.x0 < picture.x1 - 3 &&
          item.x1 > picture.x0 + 3 &&
          item.baseline > picture.y0 + 2 &&
          item.baseline - item.size * 0.5 < picture.y1
      ),
      wrap: flow.inCell ? undefined : wrapLines(lines, picture, flow),
    });
  }
  // Pictures next to each other share one line.
  for (const picture of inline.sort((a, b) => a.x0 - b.x0)) {
    const neighbour = entries.find(
      (entry): entry is Extract<Entry, { type: "picture" }> =>
        entry.type === "picture" &&
        entry.pictures.every(
          (other) =>
            Math.min(other.y1, picture.y1) - Math.max(other.y0, picture.y0) >
              (picture.y1 - picture.y0) * 0.5 && picture.x0 >= other.x1 - 2
        )
    );
    if (neighbour) neighbour.pictures.push(picture);
    else entries.push({ type: "picture", y: picture.y0, pictures: [picture] });
  }
  entries.sort((a, b) => a.y - b.y);

  const blocks: Block[] = [];
  let bottom = flow.top;
  let pending: Line[] = [];
  let align: ParagraphBlock["align"] = "left";

  const flush = () => {
    for (const group of groupLines(pending, flow)) {
      const paragraph = makeParagraph(group, flow, context, align);
      if (!paragraph.runs.some((run) => run.text.trim())) continue;
      const lineTop =
        group[0].baseline - (paragraph.lineHeight - DESCENT * paragraph.size);
      paragraph.before = Math.max(0, lineTop - bottom);
      bottom = group[group.length - 1].baseline + DESCENT * paragraph.size;
      align = paragraph.align;
      blocks.push(paragraph);
    }
    pending = [];
  };

  for (const entry of entries) {
    if (entry.type === "line") {
      pending.push(entry.line);
      continue;
    }
    flush();

    if (entry.type === "table") {
      const { table } = entry;
      blocks.push({
        kind: "table",
        table,
        left: table.x0 - flow.x0,
        before: Math.max(0, table.y0 - bottom),
        cells: table.cells.map((cell) => ({
          cell,
          blocks: arrangeFlow(
            cell.items,
            { tables: [], pictures: cell.pictures, separators: [] },
            {
              x0: cell.x0 + 5,
              x1: cell.x1 - 5,
              top: cell.y0,
              pageIndex: flow.pageIndex,
              inCell: true,
            },
            context
          ),
        })),
        breakBefore: null,
      });
      bottom = table.y1;
    } else if (entry.type === "separator") {
      const previous = blocks[blocks.length - 1];
      if (
        previous?.kind === "paragraph" &&
        !previous.borderBottom &&
        previous.align !== "right" &&
        entry.box.y0 - bottom < 6
      ) {
        previous.borderBottom = entry.box.color;
      } else {
        blocks.push({
          ...emptyParagraph(context),
          size: 2,
          lineHeight: 2.4,
          before: Math.max(0, entry.box.y0 - bottom - 2.4),
          left: Math.max(0, entry.box.x0 - flow.x0),
          right: Math.max(0, flow.x1 - entry.box.x1),
          borderBottom: entry.box.color,
        });
      }
      bottom = Math.max(bottom, entry.box.y1);
    } else {
      for (const [index, box] of entry.pictures.entries()) {
        const available = flow.x1 - flow.x0;
        const scale = Math.min(1, available / (box.x1 - box.x0));
        const center = Math.abs(box.x0 - flow.x0 - (flow.x1 - box.x1));
        const block: ParagraphBlock = {
          ...emptyParagraph(context),
          align:
            center < Math.max(6, available * 0.03) && entry.pictures.length === 1
              ? "center"
              : "left",
          before: Math.max(0, box.y0 - bottom),
          lineHeight: 0,
          picture: {
            ...box,
            x1: box.x0 + (box.x1 - box.x0) * scale,
            y1: box.y0 + (box.y1 - box.y0) * scale,
            pageIndex: flow.pageIndex,
          },
        };
        if (index > 0) {
          floating.push({ box, behind: false });
          continue;
        }
        if (block.align === "left") block.left = Math.max(0, box.x0 - flow.x0);
        blocks.push(block);
      }
      bottom = Math.max(...entry.pictures.map((box) => box.y1));
    }
  }
  flush();

  if (floating.length) {
    let anchor = blocks.find(
      (block): block is ParagraphBlock => block.kind === "paragraph"
    );
    if (!anchor) {
      anchor = { ...emptyParagraph(context), size: 1, lineHeight: 1.2 };
      blocks.unshift(anchor);
    }
    for (const { box, behind, wrap } of floating) {
      anchor.floating.push({
        picture: { ...box, pageIndex: flow.pageIndex },
        behind,
        wrap,
      });
    }
  }

  return blocks;
}

/** A tall coloured area at the side of the page has its own column of text. */
function findSidebar(items: TextItem[], backdrops: Box[], pageWidth: number) {
  for (const area of backdrops) {
    if (area.x1 - area.x0 > pageWidth * 0.6) continue;
    const gutter =
      area.x0 < pageWidth * 0.1
        ? area.x1
        : area.x1 > pageWidth * 0.9
          ? area.x0
          : null;
    if (gutter === null) continue;

    const inside = items.filter(
      (item) => item.baseline > area.y0 && item.baseline < area.y1
    );
    if (
      inside.some((item) => item.x1 < gutter + 2) &&
      inside.some((item) => item.x0 > gutter - 2) &&
      !inside.some((item) => item.x0 < gutter - 2 && item.x1 > gutter + 2)
    ) {
      return { y0: area.y0, y1: area.y1, gutters: [gutter] };
    }
  }
  return null;
}

/** Finds text that repeats at the top or bottom of the pages. */
function takeRepeatedText(pages: PageContent[], isTop: boolean) {
  type Match = { page: number; row: TextRow; numbers: number[]; isTight: boolean };
  const groups = new Map<string, Match[]>();

  pages.forEach((page, index) => {
    const rows = groupRows(page.items);
    for (const [rowIndex, row] of rows.entries()) {
      const position = row.baseline / page.height;
      if (isTop ? position > 0.11 : position < 0.89) continue;
      const text = row.items.map((item) => item.text).join(" ").trim();
      const distance = isTop ? row.baseline : page.height - row.baseline;
      const key = `${text.replace(/\d+/g, "#")}|${Math.round(distance / 4)}`;
      // Numbered lines of the text itself can look like a header.
      const inner = rows[rowIndex + (isTop ? 1 : -1)];
      const match = {
        page: index,
        row,
        numbers: (text.match(/\d+/g) ?? []).map(Number),
        isTight:
          text.length > 40 &&
          !!inner &&
          Math.abs(inner.baseline - row.baseline) < row.size * 1.8,
      };
      groups.set(key, [...(groups.get(key) ?? []), match]);
    }
  });

  const items: TextItem[] = [];
  let pageOffset: number | null = null;
  let sourcePage = -1;
  let onFirstPage = false;

  for (const matches of groups.values()) {
    if (matches.length < Math.max(2, Math.ceil(pages.length * 0.5))) continue;

    // Every number must stay the same or follow the page number.
    const [first] = matches;
    const kinds = first.numbers.map((value, index) => {
      const values = matches.map((match) => match.numbers[index]);
      if (values.every((v, i) => v - matches[i].page === value - first.page)) return "page";
      return values.every((v) => v === value) ? "fixed" : "other";
    });
    if (kinds.includes("other")) continue;
    const tight = matches.filter((match) => match.isTight).length;
    if (kinds.includes("page") && tight > matches.length / 2) continue;

    if (sourcePage < 0) sourcePage = first.page;
    if (first.page === 0) onFirstPage = true;

    let index = 0;
    for (const item of first.row.items) {
      const text = item.text.replace(/\d+/g, (digits) => {
        if (kinds[index++] !== "page") return digits;
        pageOffset ??= Number(digits) - first.page;
        return PAGE_NUMBER;
      });
      items.push({ ...item, text });
    }
    for (const { page, row } of matches) {
      const remove = new Set(row.items);
      pages[page].items = pages[page].items.filter((item) => !remove.has(item));
    }
  }

  if (!items.length) return null;

  // A line drawn between the header or footer and the page goes with it.
  const baselines = items.map((item) => item.baseline);
  const edge = isTop ? Math.max(...baselines) : Math.min(...baselines);
  let border = false;
  for (const page of pages) {
    page.rules = page.rules.filter((rule) => {
      const distance = isTop ? rule.y0 - edge : edge - rule.y0;
      const isBorder =
        rule.horizontal &&
        rule.x1 - rule.x0 > page.width * 0.4 &&
        distance > 0 &&
        distance < 24;
      border ||= isBorder;
      return !isBorder;
    });
  }

  return { items, pageOffset, sourcePage, onFirstPage, border };
}

function countBy(values: Map<string, number>, key: string, amount: number) {
  values.set(key, (values.get(key) ?? 0) + amount);
}

const mostCommon = (values: Map<string, number>) =>
  [...values.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];

export function arrangeDocument(pages: PageContent[]): WordDocument {
  // Usual text size and font of the document
  const sizes = new Map<string, number>();
  const fonts = new Map<string, number>();
  const words = new Set<string>();
  for (const item of pages.flatMap((page) => page.items)) {
    countBy(sizes, String(roundSize(item.size)), item.text.length);
    if (item.font) countBy(fonts, item.font, item.text.length);
    for (const word of item.text.toLowerCase().match(/[\p{L}-]+/gu) ?? []) {
      words.add(word);
    }
  }
  const bodySize = Number(mostCommon(sizes) ?? 11);
  const bodyFont = mostCommon(fonts) ?? "Calibri";

  for (const page of pages) {
    for (const item of page.items) {
      // Sizes read from a hidden text layer are only estimates.
      const tolerance = /^[\u0000-\u024F\u2000-\u20CF\s]*$/.test(item.text) ? 0.12 : 0.4;
      if (item.hidden && Math.abs(item.size - bodySize) < bodySize * tolerance) {
        item.size = bodySize;
      }
    }
  }

  const header = takeRepeatedText(pages, true);
  const footer = takeRepeatedText(pages, false);

  const largeSizes = new Map<string, number>();
  for (const item of pages.flatMap((page) => page.items)) {
    const size = roundSize(item.size);
    if (size >= bodySize * 1.15 && /\p{L}/u.test(item.text)) {
      countBy(largeSizes, String(size), item.text.length);
    }
  }
  const headingSizes: number[] = [];
  for (const size of [...largeSizes.keys()].map(Number).sort((a, b) => b - a)) {
    if (!headingSizes.some((other) => Math.abs(other - size) < 0.6)) {
      headingSizes.push(size);
    }
  }

  const context: Context = {
    bodySize,
    bodyFont,
    headingSizes: headingSizes.slice(0, 4),
    words,
  };

  const contents = pages.map((page) => {
    const objects = findObjects(page);
    // White text needs its dark background, which is not kept outside tables.
    for (const item of objects.items) {
      const hasBackdrop = objects.backdrops.some((area) =>
        contains(area, itemCenter(item))
      );
      if (
        luminance(item.color) > 0.85 &&
        !item.shade &&
        !objects.background &&
        !hasBackdrop
      ) {
        item.color = "000000";
      }
    }
    return objects;
  });

  // Margins, shared by all pages of the same size
  const sizeKey = (page: PageContent) =>
    `${Math.round(page.width)}x${Math.round(page.height)}`;
  const margins = new Map<string, Section["margins"]>();
  pages.forEach((page, index) => {
    const { items, tables, pictures, separators } = contents[index];
    const small = pictures.filter(
      (picture) => picture.x1 - picture.x0 < page.width * 0.9
    );
    const boxes = [
      ...items.map((item) => ({
        x0: item.x0,
        x1: item.x1,
        y0: item.baseline - item.size,
        y1: item.baseline + item.size * DESCENT,
      })),
      ...tables,
      ...small,
      ...separators,
    ];
    if (!boxes.length) return;
    const clamp = (value: number, high: number) =>
      Math.min(high, Math.max(14, value));
    const own = {
      left: clamp(Math.min(...boxes.map((box) => box.x0)), page.width * 0.3),
      right: clamp(page.width - Math.max(...boxes.map((box) => box.x1)), page.width * 0.3),
      top: clamp(Math.min(...boxes.map((box) => box.y0)), page.height * 0.3),
      bottom: clamp(page.height - Math.max(...boxes.map((box) => box.y1)), page.height * 0.3),
    };
    const shared = margins.get(sizeKey(page));
    margins.set(
      sizeKey(page),
      shared
        ? {
            left: Math.min(shared.left, own.left),
            right: Math.min(shared.right, own.right),
            top: Math.min(shared.top, own.top),
            bottom: Math.min(shared.bottom, own.bottom),
          }
        : own
    );
  });
  for (const margin of margins.values()) {
    if (margin.right > margin.left && margin.right < margin.left * 1.6) {
      margin.right = margin.left;
    }
  }

  const sections: Section[] = [];

  pages.forEach((page, pageIndex) => {
    const objects = contents[pageIndex];
    const margin = margins.get(sizeKey(page)) ?? { left: 36, right: 36, top: 36, bottom: 36 };
    let startsPage = true;
    let top = margin.top;
    const pageBlocks: Block[] = [];

    const addBlocks = (blocks: Block[], columns: Section["columns"]) => {
      const last = sections[sections.length - 1];
      const canContinue =
        last &&
        !columns.length &&
        !last.columns.length &&
        last.width === page.width &&
        last.height === page.height;

      if (canContinue) {
        if (startsPage) {
          if (!blocks.length) blocks = [emptyParagraph(context)];
          blocks[0].breakBefore = "page";
        }
        last.blocks.push(...blocks);
      } else {
        sections.push({
          width: page.width,
          height: page.height,
          // Some room at the bottom keeps small font differences on one page.
          margins: {
            ...margin,
            bottom: footer
              ? Math.max(24, page.height - Math.min(...footer.items.map((item) => item.baseline - item.size)) + 4)
              : Math.max(18, Math.min(margin.bottom, 36)),
          },
          startsPage,
          columns,
          blocks: blocks.length ? blocks : [emptyParagraph(context)],
        });
      }
      pageBlocks.push(...blocks);
      startsPage = false;
    };

    const inArea = (y: number, y0: number, y1: number) => y >= y0 && y < y1;
    const middle = (box: Box) => (box.y0 + box.y1) / 2;

    const arrangeArea = (y0: number, y1: number) => {
      const items = objects.items.filter((item) => inArea(item.baseline, y0, y1));
      const tables = objects.tables.filter((box) => inArea(middle(box), y0, y1));
      const pictures = objects.pictures.filter((box) => inArea(middle(box), y0, y1));
      const separators = objects.separators.filter((box) => inArea(box.y0, y0, y1));
      if (!items.length && !tables.length && !pictures.length && !separators.length) return;

      const area =
        findSidebar(items, objects.backdrops, page.width) ??
        findColumns(items, [...tables, ...pictures]);
      if (!area) {
        const blocks = arrangeFlow(
          items,
          { tables, pictures, separators },
          { x0: margin.left, x1: page.width - margin.right, top, pageIndex, inCell: false },
          context
        );
        addBlocks(blocks, []);
        const bottoms = [
          ...items.map((item) => item.baseline + item.size * DESCENT),
          ...[...tables, ...pictures, ...separators].map((box) => box.y1),
        ];
        top = Math.max(top, ...bottoms);
        return;
      }

      const start = area.y0 - 1;
      const end = area.y1 + 1;
      arrangeArea(y0, start);

      const edges = [-Infinity, ...area.gutters, Infinity];
      const columns: { box: Box; blocks: Block[] }[] = [];
      let bottom = top;

      for (let i = 0; i + 1 < edges.length; i++) {
        const inColumn = (box: { x0: number; x1: number }) => {
          const center = (box.x0 + box.x1) / 2;
          return center >= edges[i] && center < edges[i + 1];
        };
        const own = {
          items: items.filter((item) => inArea(item.baseline, start, end) && inColumn(item)),
          tables: tables.filter((box) => inArea(middle(box), start, end) && inColumn(box)),
          pictures: pictures.filter((box) => inArea(middle(box), start, end) && inColumn(box)),
          separators: separators.filter((box) => inArea(box.y0, start, end) && inColumn(box)),
        };
        const boxes = [...own.items, ...own.tables, ...own.pictures];
        const box = {
          x0: Math.min(...boxes.map((other) => other.x0)),
          x1: Math.max(...boxes.map((other) => other.x1)),
          y0: 0,
          y1: 0,
        };
        const blocks = arrangeFlow(
          own.items,
          own,
          { x0: box.x0, x1: box.x1, top, pageIndex, inCell: false },
          context
        );
        if (i > 0 && blocks.length) blocks[0].breakBefore = "column";
        columns.push({ box, blocks });
        bottom = Math.max(
          bottom,
          ...own.items.map((item) => item.baseline + item.size * DESCENT),
          ...[...own.tables, ...own.pictures].map((other) => other.y1)
        );
      }

      addBlocks(
        columns.flatMap((column) => column.blocks),
        columns.map(({ box }, i) => {
          const next = columns[i + 1]?.box.x0;
          const from = i === 0 ? margin.left : box.x0;
          const to = next === undefined
            ? Math.max(box.x1 + 2, page.width - margin.right)
            : Math.min(box.x1 + 3, next - 4);
          return { width: to - from, space: next === undefined ? 0 : next - to };
        })
      );
      top = bottom;
      arrangeArea(end, y1);
    };

    arrangeArea(-Infinity, Infinity);
    if (startsPage) addBlocks([], []);

    const behind: Picture[] = objects.backdrops.map((area) => ({ ...area, pageIndex }));
    if (objects.background) {
      behind.push({ ...objects.background, pageIndex, withoutText: true });
    }
    for (const text of page.rotatedTexts) {
      const { x0, y0, x1, y1 } = text;
      behind.push({ x0, y0, x1, y1, pageIndex, rotatedText: text });
    }
    const anchor = pageBlocks.find(
      (block): block is ParagraphBlock => block.kind === "paragraph"
    );
    anchor?.floating.unshift(...behind.map((picture) => ({ picture, behind: true })));
  });

  const arrangeRepeated = (part: ReturnType<typeof takeRepeatedText>): Block[] => {
    if (!part) return [];
    const page = pages[part.sourcePage];
    const margin = margins.get(sizeKey(page)) ?? { left: 36, right: 36, top: 36, bottom: 36 };
    const blocks = arrangeFlow(
      part.items,
      { tables: [], pictures: [], separators: [] },
      {
        x0: margin.left,
        x1: page.width - margin.right,
        top: Math.min(...part.items.map((item) => item.baseline - item.size)),
        pageIndex: part.sourcePage,
        inCell: true,
      },
      context
    );
    const last = blocks[blocks.length - 1];
    if (part.border && part === header && last?.kind === "paragraph") {
      last.borderBottom = "000000";
    }
    return blocks;
  };

  const repeated = [header, footer].filter((part) => part !== null);
  const pageOffset = footer?.pageOffset ?? header?.pageOffset ?? 1;

  return {
    sections,
    header: arrangeRepeated(header),
    footer: arrangeRepeated(footer),
    headerTop: header
      ? Math.max(10, Math.min(...header.items.map((item) => item.baseline - item.size)))
      : 36,
    footerBottom: footer
      ? Math.max(
          10,
          pages[footer.sourcePage].height -
            Math.max(...footer.items.map((item) => item.baseline + item.size * DESCENT))
        )
      : 18,
    plainFirstPage: repeated.length > 0 && repeated.every((part) => !part.onFirstPage),
    firstPageNumber: pageOffset,
    font: bodyFont,
    size: bodySize,
  };
}
