import type { Box, TextItem } from "./readPage";

/** Text on one row, or an object that takes up space in the layout. */
type Segment = { x0: number; x1: number; text: string; isObject: boolean };
type Row = {
  y: number;
  /** Highest and lowest baseline in the row. */
  from: number;
  to: number;
  size: number;
  segments: Segment[];
};

export type ColumnArea = {
  y0: number;
  y1: number;
  /** Horizontal positions that separate the columns. */
  gutters: number[];
};

const MIN_GUTTER = 8;

export type TextRow = { baseline: number; size: number; items: TextItem[] };

/** Groups text that sits on the same line. */
export function groupRows(items: TextItem[]): TextRow[] {
  const rows: TextRow[] = [];

  for (const item of [...items].sort((a, b) => a.baseline - b.baseline)) {
    let best: TextRow | null = null;
    // Raised and lowered text belongs to the row it is closest to.
    for (let i = rows.length - 1; i >= 0 && i >= rows.length - 4; i--) {
      const distance = Math.abs(item.baseline - rows[i].baseline);
      if (
        distance < 0.5 * Math.max(item.size, rows[i].size) &&
        (!best || distance < Math.abs(item.baseline - best.baseline))
      ) {
        best = rows[i];
      }
    }

    if (!best) {
      rows.push({ baseline: item.baseline, size: item.size, items: [item] });
      continue;
    }

    best.items.push(item);
    // The largest text decides where the baseline is.
    if (item.size > best.size * 1.05) {
      best.size = item.size;
      best.baseline = item.baseline;
    }
  }

  for (const row of rows) row.items.sort((a, b) => a.x0 - b.x0);
  return rows.sort((a, b) => a.baseline - b.baseline);
}

function makeRows(items: TextItem[], objects: Box[]): Row[] {
  const rows: Row[] = groupRows(items).map((row) => {
    const segments: Segment[] = [];
    for (const item of row.items) {
      const last = segments[segments.length - 1];
      if (last && item.x0 - last.x1 < row.size * 0.75) {
        last.x1 = Math.max(last.x1, item.x1);
        last.text += item.text;
      } else {
        segments.push({ x0: item.x0, x1: item.x1, text: item.text, isObject: false });
      }
    }
    const baselines = row.items.map((item) => item.baseline);
    return {
      y: row.baseline,
      from: Math.min(...baselines),
      to: Math.max(...baselines),
      size: row.size,
      segments,
    };
  });

  for (const object of objects) {
    const middle = (object.y0 + object.y1) / 2;
    rows.push({
      y: middle,
      from: middle,
      to: middle,
      size: object.y1 - object.y0,
      segments: [{ x0: object.x0, x1: object.x1, text: "", isObject: true }],
    });
  }

  return rows.sort((a, b) => a.y - b.y);
}

const median = (values: number[]) =>
  [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)] ?? 0;

/** Finds the longest run of rows that leaves the given position empty. */
function findRun(rows: Row[], x: number) {
  let best: Row[] = [];
  let run: Row[] = [];
  let left = -Infinity;
  let right = Infinity;

  const finish = () => {
    if (run.length > best.length) best = run;
    run = [];
    left = -Infinity;
    right = Infinity;
  };

  for (const row of rows) {
    let nextLeft = left;
    let nextRight = right;
    let crossed = false;

    for (const segment of row.segments) {
      if (segment.x0 < x && segment.x1 > x) crossed = true;
      else if (segment.x1 <= x) nextLeft = Math.max(nextLeft, segment.x1);
      else nextRight = Math.min(nextRight, segment.x0);
    }

    if (crossed || nextRight - nextLeft < MIN_GUTTER) {
      finish();
      continue;
    }
    left = nextLeft;
    right = nextRight;
    run.push(row);
  }
  finish();

  return best;
}

const sideOf = (rows: Row[], x: number, isLeft: boolean) =>
  rows
    .map((row) => ({
      ...row,
      segments: row.segments.filter((segment) =>
        isLeft ? segment.x1 <= x : segment.x0 >= x
      ),
    }))
    .filter((row) => row.segments.length);

/** Tells real text columns apart from short values lined up like a table. */
function isColumnGutter(run: Row[], x: number): boolean {
  const left = sideOf(run, x, true);
  const right = sideOf(run, x, false);
  const textLeft = left.filter((row) => row.segments.some((s) => !s.isObject));
  const textRight = right.filter((row) => row.segments.some((s) => !s.isObject));
  if (textLeft.length < 3 || textRight.length < 3) return false;
  if (textLeft.length + textRight.length < 9) return false;

  const lengths = (rows: Row[]) =>
    rows.map((row) => row.segments.reduce((sum, s) => sum + s.text.length, 0));
  const leftLength = median(lengths(textLeft));
  const rightLength = median(lengths(textRight));
  // Bullets and numbers in front of text are not a column.
  if (leftLength < 5 || rightLength < 5) return false;

  const sharedRows = textLeft.filter((row) =>
    textRight.some((other) => Math.abs(other.y - row.y) < 0.5)
  ).length;
  const shared = sharedRows / Math.min(textLeft.length, textRight.length);
  return shared < 0.7 || Math.min(leftLength, rightLength) >= 25;
}

/** Finds the largest part of the page that is laid out in columns. */
export function findColumns(items: TextItem[], objects: Box[]): ColumnArea | null {
  const rows = makeRows(items, objects);
  const candidates = new Set<number>();

  for (const row of rows) {
    for (let i = 1; i < row.segments.length; i++) {
      const middle = (row.segments[i - 1].x1 + row.segments[i].x0) / 2;
      candidates.add(Math.round(middle / 4) * 4);
    }
  }
  // Columns whose lines never share a baseline have no gap on any row.
  const starts = new Map<number, number>();
  for (const row of rows) {
    const x = Math.round(row.segments[0].x0);
    starts.set(x, (starts.get(x) ?? 0) + 1);
  }
  for (const [x, count] of starts) if (count >= 3) candidates.add(x - 5);

  let best: { run: Row[]; x: number } | null = null;
  for (const x of candidates) {
    const run = findRun(rows, x);
    if (run.length > (best?.run.length ?? 4) && isColumnGutter(run, x)) {
      best = { run, x };
    }
  }
  if (!best) return null;

  // A title or closing line above or below the columns stays full width.
  const { x } = best;
  let run = best.run;
  const bodySize = median(run.flatMap((row) => (row.segments.some((s) => s.isObject) ? [] : [row.size])));
  const isOneSided = (row: Row) =>
    row.segments.every((s) => s.x1 <= x) || row.segments.every((s) => s.x0 >= x);
  const isSeparate = (row: Row, next: Row | undefined) =>
    isOneSided(row) &&
    !!next &&
    (row.size > bodySize * 1.3 || Math.abs(next.y - row.y) > bodySize * 2.6);
  while (run.length > 6 && isSeparate(run[0], run[1])) run = run.slice(1);
  while (run.length > 6 && isSeparate(run[run.length - 1], run[run.length - 2])) {
    run = run.slice(0, -1);
  }
  if (!isColumnGutter(run, x)) return null;

  const gutters = [x];
  for (const other of candidates) {
    if (gutters.some((gutter) => Math.abs(gutter - other) < 40)) continue;
    if (findRun(run, other).length !== run.length) continue;
    const sorted = [...gutters, other].sort((a, b) => a - b);
    const index = sorted.indexOf(other);
    const near = run
      .map((row) => ({
        ...row,
        segments: row.segments.filter(
          (s) =>
            s.x0 >= (sorted[index - 1] ?? -Infinity) &&
            s.x1 <= (sorted[index + 1] ?? Infinity)
        ),
      }))
      .filter((row) => row.segments.length);
    if (isColumnGutter(near, other)) gutters.push(other);
  }

  return {
    y0: Math.min(...run.map((row) => row.from)),
    y1: Math.max(...run.map((row) => row.to)),
    gutters: gutters.sort((a, b) => a - b),
  };
}
