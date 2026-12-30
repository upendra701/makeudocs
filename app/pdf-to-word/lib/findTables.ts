import type { Box, Fill, Graphic, PageContent, Rule, TextItem } from "./readPage";

export type TableCell = Box & {
  row: number;
  column: number;
  rowSpan: number;
  columnSpan: number;
  shade: string | null;
  /** Colours of the visible borders, or null where there is no border. */
  borders: {
    top: string | null;
    right: string | null;
    bottom: string | null;
    left: string | null;
  };
  items: TextItem[];
  pictures: Box[];
};

export type Table = Box & {
  columns: number[];
  rows: number[];
  cells: TableCell[];
};

type Line = {
  horizontal: boolean;
  /** Position across the line's direction. */
  at: number;
  from: number;
  to: number;
  color: string | null;
};

const TOUCH = 2.5;

function mergeLines(lines: Line[]): Line[] {
  const merged: Line[] = [];
  const sorted = [...lines].sort((a, b) => a.at - b.at || a.from - b.from);

  for (const line of sorted) {
    const match = merged.find(
      (other) =>
        other.horizontal === line.horizontal &&
        Math.abs(other.at - line.at) < 1.5 &&
        line.from <= other.to + TOUCH &&
        line.to >= other.from - TOUCH
    );
    if (match) {
      match.from = Math.min(match.from, line.from);
      match.to = Math.max(match.to, line.to);
      match.color ??= line.color;
    } else {
      merged.push({ ...line });
    }
  }

  return merged;
}

const crosses = (h: Line, v: Line) =>
  v.at >= h.from - TOUCH &&
  v.at <= h.to + TOUCH &&
  h.at >= v.from - TOUCH &&
  h.at <= v.to + TOUCH;

/** Groups lines that touch each other. */
function groupLines(lines: Line[]): Line[][] {
  const groups: Line[][] = [];
  const pending = new Set(lines);

  for (const start of lines) {
    if (!pending.delete(start)) continue;
    const group = [start];
    for (const line of group) {
      for (const other of pending) {
        if (
          line.horizontal !== other.horizontal &&
          crosses(line.horizontal ? line : other, line.horizontal ? other : line)
        ) {
          pending.delete(other);
          group.push(other);
        }
      }
    }
    groups.push(group);
  }

  return groups;
}

function cluster(values: number[]): number[] {
  const result: number[] = [];
  for (const value of [...values].sort((a, b) => a - b)) {
    if (!result.length || value - result[result.length - 1] > 4) {
      result.push(value);
    }
  }
  return result;
}

export const itemCenter = (item: TextItem) => ({
  x: (item.x0 + item.x1) / 2,
  y: item.baseline - item.size * 0.3,
});

export const contains = (box: Box, point: { x: number; y: number }, pad = 0) =>
  point.x >= box.x0 - pad &&
  point.x <= box.x1 + pad &&
  point.y >= box.y0 - pad &&
  point.y <= box.y1 + pad;

function buildTable(
  group: Line[],
  items: TextItem[],
  fills: Fill[],
  page: { width: number; height: number }
): Table | null {
  const horizontal = group.filter((line) => line.horizontal);
  const vertical = group.filter((line) => !line.horizontal);
  if (horizontal.length < 2 || vertical.length < 1) return null;

  const columns = cluster([
    ...vertical.map((line) => line.at),
    Math.min(...horizontal.map((line) => line.from)),
    Math.max(...horizontal.map((line) => line.to)),
  ]);
  const rows = cluster([
    ...horizontal.map((line) => line.at),
    Math.min(...vertical.map((line) => line.from)),
    Math.max(...vertical.map((line) => line.to)),
  ]);
  if (columns.length < 2 || rows.length < 2) return null;

  const box = {
    x0: columns[0],
    y0: rows[0],
    x1: columns[columns.length - 1],
    y1: rows[rows.length - 1],
  };
  const area = (box.x1 - box.x0) * (box.y1 - box.y0);
  const rowCount = rows.length - 1;
  const columnCount = columns.length - 1;

  // A single frame around most of the page is decoration.
  if (rowCount * columnCount === 1 && area > page.width * page.height * 0.5) {
    return null;
  }
  if (rowCount * columnCount > 4000) return null;

  const findBorder = (isHorizontal: boolean, at: number, middle: number) =>
    (isHorizontal ? horizontal : vertical).find(
      (line) =>
        Math.abs(line.at - at) <= 4 && line.from <= middle && line.to >= middle
    );

  // Join neighbouring cells that have no line between them.
  const owner = Array.from({ length: rowCount * columnCount }, (_, i) => i);
  const find = (index: number): number =>
    owner[index] === index ? index : (owner[index] = find(owner[index]));

  for (let r = 0; r < rowCount; r++) {
    for (let c = 0; c < columnCount; c++) {
      const index = r * columnCount + c;
      const middleY = (rows[r] + rows[r + 1]) / 2;
      const middleX = (columns[c] + columns[c + 1]) / 2;
      if (c + 1 < columnCount && !findBorder(false, columns[c + 1], middleY)) {
        owner[find(index + 1)] = find(index);
      }
      if (r + 1 < rowCount && !findBorder(true, rows[r + 1], middleX)) {
        owner[find(index + columnCount)] = find(index);
      }
    }
  }

  const areas = new Map<number, { r0: number; r1: number; c0: number; c1: number; count: number }>();
  for (let index = 0; index < owner.length; index++) {
    const r = Math.floor(index / columnCount);
    const c = index % columnCount;
    const area = areas.get(find(index));
    if (!area) {
      areas.set(find(index), { r0: r, r1: r, c0: c, c1: c, count: 1 });
    } else {
      area.r0 = Math.min(area.r0, r);
      area.r1 = Math.max(area.r1, r);
      area.c0 = Math.min(area.c0, c);
      area.c1 = Math.max(area.c1, c);
      area.count++;
    }
  }

  const cells: TableCell[] = [];
  const addCell = (r0: number, r1: number, c0: number, c1: number) => {
    const middleX = (columns[c0] + columns[c0 + 1]) / 2;
    const middleY = (rows[r0] + rows[r0 + 1]) / 2;
    const cell = {
      x0: columns[c0],
      y0: rows[r0],
      x1: columns[c1 + 1],
      y1: rows[r1 + 1],
    };
    const center = { x: (cell.x0 + cell.x1) / 2, y: (cell.y0 + cell.y1) / 2 };
    const shade = fills.filter((fill) => contains(fill, center)).pop();
    cells.push({
      ...cell,
      row: r0,
      column: c0,
      rowSpan: r1 - r0 + 1,
      columnSpan: c1 - c0 + 1,
      shade: shade?.color ?? null,
      borders: {
        top: findBorder(true, cell.y0, middleX)?.color ?? null,
        bottom: findBorder(true, cell.y1, middleX)?.color ?? null,
        left: findBorder(false, cell.x0, middleY)?.color ?? null,
        right: findBorder(false, cell.x1, middleY)?.color ?? null,
      },
      items: [],
      pictures: [],
    });
  };

  for (const { r0, r1, c0, c1, count } of areas.values()) {
    if (count === (r1 - r0 + 1) * (c1 - c0 + 1)) {
      addCell(r0, r1, c0, c1);
    } else {
      // Not a rectangle, so keep the separate cells of this area.
      for (let index = 0; index < owner.length; index++) {
        const r = Math.floor(index / columnCount);
        const c = index % columnCount;
        const root = areas.get(find(index));
        if (root?.r0 === r0 && root.c0 === c0 && root.r1 === r1 && root.c1 === c1) {
          addCell(r, r, c, c);
        }
      }
    }
  }

  for (const item of items) {
    const center = itemCenter(item);
    // The start of the text decides, so long text stays in its own cell.
    const start = { x: Math.min(center.x, item.x0 + item.size), y: center.y };
    cells
      .find((cell) => contains(cell, start, 0.5))
      ?.items.push(item);
  }

  if (!cells.some((cell) => cell.items.length)) return null;
  cells.sort((a, b) => a.row - b.row || a.column - b.column);
  return { ...box, columns, rows, cells };
}

const overlaps = (a: Box, b: Box, pad = 0) =>
  a.x0 < b.x1 + pad && a.x1 > b.x0 - pad && a.y0 < b.y1 + pad && a.y1 > b.y0 - pad;

/** Separates a page into tables, pictures, single lines and ordinary text. */
export function findObjects(page: PageContent) {
  const toLine = (rule: Rule): Line => ({
    horizontal: rule.horizontal,
    at: rule.horizontal ? (rule.y0 + rule.y1) / 2 : (rule.x0 + rule.x1) / 2,
    from: rule.horizontal ? rule.x0 : rule.y0,
    to: rule.horizontal ? rule.x1 : rule.y1,
    color: rule.color,
  });
  const isFree = (box: Box, tables: Table[]) =>
    !tables.some((table) =>
      contains(table, { x: (box.x0 + box.x1) / 2, y: (box.y0 + box.y1) / 2 }, 1)
    );

  const tables: Table[] = [];
  const looseLines: Line[] = [];
  const shapes: Graphic[] = [...page.graphics];
  const drawings = page.graphics.filter((graphic) => !graphic.raster);

  for (const group of groupLines(mergeLines(page.rules.map(toLine)))) {
    const table = buildTable(group, page.items, page.fills, page);
    // Curves and slanted lines inside a grid mean that it is a chart.
    const isChart =
      table &&
      drawings.filter((drawing) =>
        contains(table, {
          x: (drawing.x0 + drawing.x1) / 2,
          y: (drawing.y0 + drawing.y1) / 2,
        })
      ).length > 3;

    if (table && !isChart) {
      tables.push(table);
    } else if (group.length > 1) {
      for (const line of group) {
        shapes.push({
          x0: line.horizontal ? line.from : line.at - 0.5,
          x1: line.horizontal ? line.to : line.at + 0.5,
          y0: line.horizontal ? line.at - 0.5 : line.from,
          y1: line.horizontal ? line.at + 0.5 : line.to,
          raster: false,
        });
      }
    } else {
      looseLines.push(...group);
    }
  }

  // Coloured boxes behind text become table cells with a background.
  const looseFills = page.fills.filter((fill) => isFree(fill, tables));
  // Very large ones, such as sidebars, stay behind the text instead.
  const isBackdrop = (fill: Fill) =>
    fill.y1 - fill.y0 > page.height * 0.45 ||
    (fill.x1 - fill.x0) * (fill.y1 - fill.y0) > page.width * page.height * 0.3;
  const backdrops = looseFills.filter(isBackdrop);
  const textFills = looseFills.filter(
    (fill) =>
      !isBackdrop(fill) &&
      page.items.some((item) => contains(fill, itemCenter(item)))
  );
  const edges = textFills.flatMap((fill): Line[] => [
    { horizontal: true, at: fill.y0, from: fill.x0, to: fill.x1, color: null },
    { horizontal: true, at: fill.y1, from: fill.x0, to: fill.x1, color: null },
    { horizontal: false, at: fill.x0, from: fill.y0, to: fill.y1, color: null },
    { horizontal: false, at: fill.x1, from: fill.y0, to: fill.y1, color: null },
  ]);
  for (const group of groupLines(mergeLines(edges))) {
    const table = buildTable(group, page.items, page.fills, page);
    if (table && !tables.some((other) => overlaps(other, table))) {
      tables.push(table);
    }
  }
  for (const fill of looseFills) {
    if (!textFills.includes(fill) && !isBackdrop(fill)) {
      shapes.push({ ...fill, raster: false });
    }
  }

  // Join shapes that touch into whole pictures.
  let pictures: Graphic[] = [];
  for (const shape of shapes) {
    let joined = { ...shape };
    let changed = true;
    while (changed) {
      changed = false;
      pictures = pictures.filter((picture) => {
        if (!overlaps(picture, joined, picture.raster && joined.raster ? 0 : 3)) {
          return true;
        }
        joined = {
          x0: Math.min(joined.x0, picture.x0),
          y0: Math.min(joined.y0, picture.y0),
          x1: Math.max(joined.x1, picture.x1),
          y1: Math.max(joined.y1, picture.y1),
          raster: joined.raster || picture.raster,
        };
        changed = true;
        return false;
      });
    }
    pictures.push(joined);
  }

  const used = new Set(tables.flatMap((table) => table.cells.flatMap((cell) => cell.items)));
  let items = page.items.filter((item) => !used.has(item));
  let background: Graphic | null = null;
  const kept: Graphic[] = [];

  for (const picture of pictures) {
    const width = picture.x1 - picture.x0;
    const height = picture.y1 - picture.y0;
    if (width < 5 || height < 5 || (!picture.raster && width * height < 150)) continue;

    const covered = page.items.filter((item) => contains(picture, itemCenter(item)));
    const hidden = covered.filter((item) => item.hidden).length;
    const isLarge = width * height > page.width * page.height * 0.5;

    // A scan with a text layer: the text itself is what people want to edit.
    if (picture.raster && hidden > 2 && hidden >= covered.length / 2) continue;
    if (isLarge && covered.length > 3) {
      if (picture.raster) background = picture;
      continue;
    }

    // Short labels next to a drawing, such as chart axes, belong to it.
    if (!picture.raster && width > 80 && height > 60) {
      for (const item of items) {
        const box = {
          x0: item.x0,
          x1: item.x1,
          y0: item.baseline - item.size * 0.8,
          y1: item.baseline + item.size * 0.2,
        };
        if (item.text.trim().length <= 8 && overlaps(picture, box, 8)) {
          picture.x0 = Math.min(picture.x0, box.x0);
          picture.x1 = Math.max(picture.x1, box.x1);
          picture.y0 = Math.min(picture.y0, box.y0);
          picture.y1 = Math.max(picture.y1, box.y1);
        }
      }
    }

    // Text drawn on a picture stays part of that picture.
    items = items.filter((item) => !contains(picture, itemCenter(item)));

    const center = {
      x: (picture.x0 + picture.x1) / 2,
      y: (picture.y0 + picture.y1) / 2,
    };
    const cell = tables
      .flatMap((table) => table.cells)
      .find((candidate) => contains(candidate, center));
    if (cell) {
      // Text cells keep their text instead of a picture of it.
      if (!cell.items.some((item) => contains(picture, itemCenter(item)))) {
        cell.pictures.push(picture);
      }
    } else {
      kept.push(picture);
    }
  }

  const separators = looseLines.filter(
    (line) =>
      line.horizontal &&
      line.to - line.from > 40 &&
      !kept.some((picture) =>
        contains(picture, { x: (line.from + line.to) / 2, y: line.at }, 3)
      )
  );

  return {
    tables,
    pictures: kept as Box[],
    background: background as Box | null,
    backdrops,
    separators: separators.map((line) => ({
      x0: line.from,
      x1: line.to,
      y0: line.at,
      y1: line.at,
      color: line.color ?? "000000",
    })),
    items,
  };
}
