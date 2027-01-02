/*
 * Gets a photo ready for reading: finds the page or card, straightens it,
 * evens out the light and blanks out QR codes. Runs in the browser.
 */

export type Point = { x: number; y: number };
export type Prepared = {
  /** The page or card, straightened, in clean grey. */
  page: HTMLCanvasElement;
  /** What was around the page, or null when the whole picture is the page. */
  around: HTMLCanvasElement | null;
  /** The whole picture as it was, lined up with `page`, when it was not cut or turned. */
  plain: HTMLCanvasElement | null;
};

type Grey = { data: Uint8ClampedArray; width: number; height: number };

function makeCanvas(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  return canvas;
}

function context2d(canvas: HTMLCanvasElement) {
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("This browser could not open the image.");
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = "high";
  return context;
}

function resize(source: CanvasImageSource, width: number, height: number) {
  const canvas = makeCanvas(width, height);
  const context = context2d(canvas);
  context.fillStyle = "#fff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas;
}

function toGrey(canvas: HTMLCanvasElement): Grey {
  const { width, height } = canvas;
  const pixels = context2d(canvas).getImageData(0, 0, width, height).data;
  const data = new Uint8ClampedArray(width * height);
  for (let i = 0, p = 0; i < data.length; i++, p += 4) {
    data[i] = 0.299 * pixels[p] + 0.587 * pixels[p + 1] + 0.114 * pixels[p + 2];
  }
  return { data, width, height };
}

function toCanvas({ data, width, height }: Grey) {
  const canvas = makeCanvas(width, height);
  const context = context2d(canvas);
  const image = context.createImageData(width, height);
  for (let i = 0, p = 0; i < data.length; i++, p += 4) {
    image.data[p] = image.data[p + 1] = image.data[p + 2] = data[i];
    image.data[p + 3] = 255;
  }
  context.putImageData(image, 0, 0);
  return canvas;
}

/** Otsu's method: the grey level that best separates dark from light. */
function splitLevel(data: Uint8ClampedArray) {
  const counts = new Array<number>(256).fill(0);
  for (const value of data) counts[value]++;
  let sum = 0;
  counts.forEach((count, value) => (sum += count * value));
  let below = 0;
  let sumBelow = 0;
  let best = 0;
  let level = 128;
  for (let value = 0; value < 256; value++) {
    below += counts[value];
    const above = data.length - below;
    if (!below || !above) continue;
    sumBelow += counts[value] * value;
    const gap = sumBelow / below - (sum - sumBelow) / above;
    const score = below * above * gap * gap;
    if (score > best) {
      best = score;
      level = value;
    }
  }
  return level;
}

/** Groups of touching "on" cells, biggest first. */
function groups(on: Uint8Array, width: number, height: number) {
  const seen = new Uint8Array(on.length);
  const found: number[][] = [];
  for (let start = 0; start < on.length; start++) {
    if (!on[start] || seen[start]) continue;
    const cells = [start];
    seen[start] = 1;
    for (let k = 0; k < cells.length; k++) {
      const cell = cells[k];
      const x = cell % width;
      const near = [
        x > 0 ? cell - 1 : -1,
        x < width - 1 ? cell + 1 : -1,
        cell - width,
        cell + width,
      ];
      for (const next of near) {
        if (next >= 0 && next < width * height && on[next] && !seen[next]) {
          seen[next] = 1;
          cells.push(next);
        }
      }
    }
    found.push(cells);
  }
  return found.sort((a, b) => b.length - a.length);
}

/** Grows the cells equal to `value` by one in each direction. */
function spread(on: Uint8Array<ArrayBuffer>, width: number, height: number, value: 0 | 1) {
  const last = width * (height - 1);
  return on.map((cell, i) => {
    const x = i % width;
    const near =
      cell === value ||
      (x > 0 ? on[i - 1] === value : value === 0) ||
      (x < width - 1 ? on[i + 1] === value : value === 0) ||
      (i >= width ? on[i - width] === value : value === 0) ||
      (i < last ? on[i + width] === value : value === 0);
    return near ? value : cell;
  });
}

function polygonArea(points: Point[]) {
  let area = 0;
  points.forEach((a, i) => {
    const b = points[(i + 1) % points.length];
    area += a.x * b.y - b.x * a.y;
  });
  return Math.abs(area) / 2;
}

function convexHull(points: Point[]) {
  const sorted = [...points].sort((a, b) => a.x - b.x || a.y - b.y);
  const turn = (o: Point, a: Point, b: Point) =>
    (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const half = (list: Point[]) => {
    const line: Point[] = [];
    for (const point of list) {
      while (line.length > 1 && turn(line[line.length - 2], line[line.length - 1], point) <= 0) line.pop();
      line.push(point);
    }
    line.pop();
    return line;
  };
  return [...half(sorted), ...half(sorted.reverse())];
}

/**
 * Corners of a light page or card lying on something darker, clockwise from
 * the top left, or null when nothing is clearly a page.
 */
export function findPage(source: HTMLCanvasElement): Point[] | null {
  const scale = Math.min(1, 480 / Math.max(source.width, source.height));
  /* Shrink in halves so cloth and paper texture averages out. */
  let step = source;
  while (step.width * 0.5 > source.width * scale) step = resize(step, step.width / 2, step.height / 2);
  const { data, width, height } = toGrey(resize(step, source.width * scale, source.height * scale));
  const total = width * height;
  const start = splitLevel(data);
  let best: { quad: Point[]; score: number } | null = null;

  /*
   * A light pattern next to the page can join on to it at one brightness
   * and not at another, so try several, trimming the edges too, and keep the cleanest rectangle.
   */
  for (let level = Math.max(20, start - 24); level < Math.min(235, start + 72); level += 8) {
    /* Widen the light parts first, so a printed rule does not cut the page in two. */
    let on = Uint8Array.from(data, (value) => (value > level ? 1 : 0));
    for (let i = 0; i < 2; i++) on = spread(on, width, height, 1);
    for (let trim = 0; trim < 5; trim++) {
      on = spread(on, width, height, 0);
      if (trim < 1) continue;
      for (const cells of groups(on, width, height).slice(0, 2)) {
        if (cells.length < total * 0.04) break;
        const rows = new Map<number, [number, number]>();
        for (const cell of cells) {
          const y = Math.floor(cell / width);
          const x = cell % width;
          const row = rows.get(y);
          if (!row) rows.set(y, [x, x]);
          else {
            row[0] = Math.min(row[0], x);
            row[1] = Math.max(row[1], x);
          }
        }
        const outline: Point[] = [];
        let filled = 0;
        rows.forEach(([left, right], y) => {
          outline.push({ x: left, y }, { x: right, y });
          filled += right - left + 1;
        });
        const hull = convexHull(outline);
        const hullArea = polygonArea(hull);
        if (hullArea < total * 0.08 || hullArea > total * 0.92 || cells.length < hullArea * 0.35) continue;
        const pick = (score: (p: Point) => number) =>
          hull.reduce((top, p) => (score(p) > score(top) ? p : top));
        const quad = [
          pick((p) => -p.x - p.y),
          pick((p) => p.x - p.y),
          pick((p) => p.x + p.y),
          pick((p) => p.y - p.x),
        ];
        /* A light block that runs to three edges is part of a design, not a page on a table. */
        const sides = [
          Math.min(...hull.map((p) => p.x)) < 9,
          Math.max(...hull.map((p) => p.x)) > width - 10,
          Math.min(...hull.map((p) => p.y)) < 9,
          Math.max(...hull.map((p) => p.y)) > height - 10,
        ];
        if (sides.filter(Boolean).length > 2) continue;
        const fit = Math.min(1, filled / hullArea) * Math.min(1, polygonArea(quad) / hullArea);
        if (fit > 0.88 && (!best || fit ** 4 * hullArea > best.score)) {
          const middle = {
            x: quad.reduce((sum, p) => sum + p.x, 0) / 4,
            y: quad.reduce((sum, p) => sum + p.y, 0) / 4,
          };
          /* Put back what the shaving and rounded corners took off. */
          const grow = Math.sqrt(hullArea / polygonArea(quad)) + (trim * 2) / Math.sqrt(hullArea);
          best = {
            score: fit ** 4 * hullArea,
            quad: quad.map((p) => ({
              x: Math.max(0, Math.min(source.width - 1, (middle.x + (p.x - middle.x) * grow) / scale)),
              y: Math.max(0, Math.min(source.height - 1, (middle.y + (p.y - middle.y) * grow) / scale)),
            })),
          };
        }
      }
    }
  }
  return best?.quad ?? null;
}

/** Pulls a four-cornered area out of the picture as a flat rectangle. */
function flatten(source: HTMLCanvasElement, quad: Point[], longSide: number) {
  const [a, b, c, d] = quad;
  const side = (p: Point, q: Point) => Math.hypot(p.x - q.x, p.y - q.y);
  const wide = Math.max(side(a, b), side(d, c));
  const tall = Math.max(side(a, d), side(b, c));
  const scale = Math.min(4, longSide / Math.max(wide, tall));
  const width = Math.round(wide * scale);
  const height = Math.round(tall * scale);

  /* Square to quad mapping. */
  const dx1 = b.x - c.x;
  const dx2 = d.x - c.x;
  const sx = a.x - b.x + c.x - d.x;
  const dy1 = b.y - c.y;
  const dy2 = d.y - c.y;
  const sy = a.y - b.y + c.y - d.y;
  const det = dx1 * dy2 - dx2 * dy1 || 1;
  const g = (sx * dy2 - dx2 * sy) / det;
  const h = (dx1 * sy - sx * dy1) / det;

  const from = toGrey(source);
  const data = new Uint8ClampedArray(width * height);
  for (let y = 0; y < height; y++) {
    const v = y / height;
    for (let x = 0; x < width; x++) {
      const u = x / width;
      const w = g * u + h * v + 1;
      const px = ((b.x - a.x + g * b.x) * u + (d.x - a.x + h * d.x) * v + a.x) / w;
      const py = ((b.y - a.y + g * b.y) * u + (d.y - a.y + h * d.y) * v + a.y) / w;
      const x0 = Math.max(0, Math.min(from.width - 2, Math.floor(px)));
      const y0 = Math.max(0, Math.min(from.height - 2, Math.floor(py)));
      const fx = Math.max(0, Math.min(1, px - x0));
      const fy = Math.max(0, Math.min(1, py - y0));
      const i = y0 * from.width + x0;
      const top = from.data[i] * (1 - fx) + from.data[i + 1] * fx;
      const bottom = from.data[i + from.width] * (1 - fx) + from.data[i + from.width + 1] * fx;
      data[y * width + x] = top * (1 - fy) + bottom * fy;
    }
  }
  return toCanvas({ data, width, height });
}

/** How bright the paper is at any point, going by the lighter pixels near it. */
function paperLight({ data, width, height }: Grey, size: number) {
  const columns = Math.ceil(width / size);
  const rows = Math.ceil(height / size);
  const step = Math.max(1, Math.floor(size / 12));
  const paper = new Float32Array(columns * rows);
  for (let i = 0; i < paper.length; i++) {
    const top = Math.floor(i / columns) * size;
    const left = (i % columns) * size;
    const values: number[] = [];
    for (let y = top; y < Math.min(height, top + size); y += step) {
      for (let x = left; x < Math.min(width, left + size); x += step) values.push(data[y * width + x]);
    }
    values.sort((p, q) => p - q);
    paper[i] = values[Math.floor(values.length * 0.85)] ?? 255;
  }
  const smooth = paper.map((_, i) => {
    const row = Math.floor(i / columns);
    const column = i % columns;
    let sum = 0;
    let count = 0;
    for (let y = Math.max(0, row - 1); y <= Math.min(rows - 1, row + 1); y++) {
      for (let x = Math.max(0, column - 1); x <= Math.min(columns - 1, column + 1); x++) {
        sum += paper[y * columns + x];
        count++;
      }
    }
    return sum / count;
  });
  return (x: number, y: number) => {
    const gy = Math.max(0, Math.min(rows - 1, y / size - 0.5));
    const gx = Math.max(0, Math.min(columns - 1, x / size - 0.5));
    const y0 = Math.floor(gy);
    const x0 = Math.floor(gx);
    const y1 = Math.min(rows - 1, y0 + 1);
    const x1 = Math.min(columns - 1, x0 + 1);
    const top = smooth[y0 * columns + x0] * (1 - gx + x0) + smooth[y0 * columns + x1] * (gx - x0);
    const bottom = smooth[y1 * columns + x0] * (1 - gx + x0) + smooth[y1 * columns + x1] * (gx - x0);
    return top * (1 - gy + y0) + bottom * (gy - y0);
  };
}

/** Makes paper white and ink dark everywhere, whatever the light was like. */
function evenLight(source: HTMLCanvasElement) {
  const grey = toGrey(source);
  const { data, width, height } = grey;

  /* Light text on a dark page: turn it round first. */
  const sorted = Uint8ClampedArray.from(data.filter((_, i) => i % 97 === 0)).sort();
  const middle = sorted[Math.floor(sorted.length / 2)];
  const lightest = sorted[Math.floor(sorted.length * 0.98)];
  const darkest = sorted[Math.floor(sorted.length * 0.02)];
  if (lightest - middle > (middle - darkest) * 1.5) {
    for (let i = 0; i < data.length; i++) data[i] = 255 - data[i];
  }

  /*
   * The fine grid follows small changes such as highlighter pen; the coarse
   * one stops thick letters from being taken for dark paper.
   */
  const longSide = Math.max(width, height);
  const fine = paperLight(grey, Math.max(8, Math.round(longSide / 110)));
  const coarse = paperLight(grey, Math.max(16, Math.round(longSide / 30)));
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const value = data[y * width + x] / Math.max(40, fine(x, y), coarse(x, y) * 0.45);
      /* Stretch so paper is white and ink is near black. */
      data[y * width + x] = Math.max(0, Math.min(255, ((value - 0.25) / 0.62) * 255));
    }
  }
  return grey;
}

/** Whites out QR codes, which otherwise come back as lines of junk. */
function blankCodes(grey: Grey) {
  const { data, width, height } = grey;
  const size = Math.max(8, Math.round(Math.max(width, height) / 70));
  const columns = Math.floor(width / size);
  const rows = Math.floor(height / size);
  const dense = new Uint8Array(columns * rows);
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      let ink = 0;
      for (let y = row * size; y < (row + 1) * size; y++) {
        for (let x = column * size; x < (column + 1) * size; x++) if (data[y * width + x] < 150) ink++;
      }
      const share = ink / (size * size);
      dense[row * columns + column] = share > 0.25 && share < 0.85 ? 1 : 0;
    }
  }
  for (const cells of groups(dense, columns, rows)) {
    if (cells.length < 30) break;
    const xs = cells.map((cell) => cell % columns);
    const ys = cells.map((cell) => Math.floor(cell / columns));
    const left = Math.min(...xs);
    const right = Math.max(...xs) + 1;
    const top = Math.min(...ys);
    const bottom = Math.max(...ys) + 1;
    const shape = (right - left) / (bottom - top);
    if (cells.length < (right - left) * (bottom - top) * 0.8 || shape < 0.75 || shape > 1.33) continue;
    for (let y = Math.max(0, (top - 1) * size); y < Math.min(height, (bottom + 1) * size); y++) {
      data.fill(255, y * width + Math.max(0, (left - 1) * size), y * width + Math.min(width, (right + 1) * size));
    }
  }
  return grey;
}

/** How far the lines of text slope, in degrees. */
function textSlope(grey: Grey) {
  const step = Math.max(1, Math.round(Math.max(grey.width, grey.height) / 700));
  const ink: Point[] = [];
  for (let y = 0; y < grey.height; y += step) {
    for (let x = 0; x < grey.width; x += step) if (grey.data[y * grey.width + x] < 110) ink.push({ x: x / step, y: y / step });
  }
  if (ink.length < 200) return 0;
  const score = (degrees: number) => {
    const slope = Math.tan((degrees * Math.PI) / 180);
    const rows = new Map<number, number>();
    for (const p of ink) {
      const row = Math.round(p.y - p.x * slope);
      rows.set(row, (rows.get(row) ?? 0) + 1);
    }
    let sum = 0;
    rows.forEach((count) => (sum += count * count));
    return sum;
  };
  let best = 0;
  let top = score(0) * 1.02;
  for (let degrees = -12; degrees <= 12; degrees += 0.25) {
    const value = score(degrees);
    if (value > top) {
      top = value;
      best = degrees;
    }
  }
  return best;
}

function rotate(source: HTMLCanvasElement, degrees: number) {
  const angle = (degrees * Math.PI) / 180;
  const canvas = makeCanvas(
    source.width * Math.cos(angle) + source.height * Math.abs(Math.sin(angle)),
    source.height * Math.cos(angle) + source.width * Math.abs(Math.sin(angle)),
  );
  const context = context2d(canvas);
  context.fillStyle = "#fff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.translate(canvas.width / 2, canvas.height / 2);
  context.rotate(angle);
  context.drawImage(source, -source.width / 2, -source.height / 2);
  return canvas;
}

type Mark = { cells: number[]; x0: number; y0: number; x1: number; y1: number };

/** Every separate blob of ink. */
function marks({ data, width, height }: Grey): Mark[] {
  const on = Uint8Array.from(data, (value) => (value < 140 ? 1 : 0));
  return groups(on, width, height).map((cells) => {
    const mark = { cells, x0: width, y0: height, x1: 0, y1: 0 };
    for (const cell of cells) {
      const x = cell % width;
      const y = Math.floor(cell / width);
      if (x < mark.x0) mark.x0 = x;
      if (x > mark.x1) mark.x1 = x;
      if (y < mark.y0) mark.y0 = y;
      if (y > mark.y1) mark.y1 = y;
    }
    return mark;
  });
}

/**
 * Removes long printed rules but leaves letters that touch them: only the
 * thin streak found at the same height across a wide stretch is taken out.
 */
function removeRules(grey: Grey, across: boolean) {
  const { data, width, height } = grey;
  const length = across ? width : height;
  const at = (along: number, over: number) => (across ? over * width + along : along * width + over);
  for (const mark of marks(grey)) {
    const [from, to, low, high] = across ? [mark.x0, mark.x1, mark.y0, mark.y1] : [mark.y0, mark.y1, mark.x0, mark.x1];
    if (to - from < length * 0.2) continue;
    const thick = Math.max(6, Math.round(Math.max(width, height) / 180));
    /* Thin streaks in each column, by their middle. */
    const streaks: [number, number][][] = [];
    for (let i = from; i <= to; i++) {
      const found: [number, number][] = [];
      for (let j = low; j <= high; j++) {
        if (data[at(i, j)] >= 140) continue;
        const start = j;
        while (j <= high && data[at(i, j)] < 140) j++;
        if (j - start <= thick) found.push([start, j - 1]);
      }
      streaks.push(found);
    }
    const reach = Math.round(length * 0.04);
    const erase: [number, number, number][] = [];
    streaks.forEach((found, i) => {
      for (const [start, end] of found) {
        const middle = (start + end) / 2;
        let hits = 0;
        let seen = 0;
        for (let k = Math.max(0, i - reach); k <= Math.min(streaks.length - 1, i + reach); k += 3) {
          seen++;
          if (streaks[k].some(([p, q]) => Math.abs((p + q) / 2 - middle) <= 2 + Math.abs(k - i) * 0.03)) hits++;
        }
        if (hits > seen * 0.7) erase.push([from + i, start, end]);
      }
    });
    if (erase.length < length * 0.15) continue;
    for (const [i, start, end] of erase) {
      for (let j = Math.max(0, start - 2); j <= Math.min((across ? height : width) - 1, end + 2); j++) data[at(i, j)] = 255;
    }
  }
}

/** Removes the dark rim left around a page that was cut out of a photo. */
function removeRim(grey: Grey) {
  const { data, width, height } = grey;
  for (const { cells, x0, y0, x1, y1 } of marks(grey)) {
    if (x0 > 2 && y0 > 2 && x1 < width - 3 && y1 < height - 3) continue;
    for (const cell of cells) {
      /* Take the soft grey edge with it. */
      for (let y = -2; y <= 2; y++) {
        for (let x = -2; x <= 2; x++) {
          const i = cell + y * width + x;
          if (i >= 0 && i < data.length) data[i] = 255;
        }
      }
    }
  }
}

/** Removes small print that runs sideways and would join on to nearby lines. */
function removeSideways(grey: Grey) {
  const all = marks(grey).filter((mark) => mark.cells.length > 12);
  const heights = all.map((mark) => mark.y1 - mark.y0 + 1).filter((value) => value >= 9).sort((a, b) => a - b);
  const usual = heights[Math.floor(heights.length / 2)] ?? 0;
  const stacks: { x0: number; x1: number; y1: number; top: number; marks: Mark[] }[] = [];
  for (const mark of all.filter((item) => item.x1 - item.x0 < usual * 1.6).sort((a, b) => a.y0 - b.y0)) {
    const stack = stacks.find((item) => {
      const shared = Math.min(item.x1, mark.x1) - Math.max(item.x0, mark.x0) + 1;
      return mark.y0 - item.y1 < usual * 0.3 && shared > Math.min(item.x1 - item.x0, mark.x1 - mark.x0) * 0.7 && Math.max(item.x1, mark.x1) - Math.min(item.x0, mark.x0) < usual * 1.4;
    });
    if (stack) {
      stack.x0 = Math.min(stack.x0, mark.x0);
      stack.x1 = Math.max(stack.x1, mark.x1);
      stack.y1 = Math.max(stack.y1, mark.y1);
      stack.marks.push(mark);
    } else stacks.push({ x0: mark.x0, x1: mark.x1, y1: mark.y1, top: mark.y0, marks: [mark] });
  }
  for (const stack of stacks) {
    if (stack.marks.length < 7 || stack.y1 - stack.top < usual * 6) continue;
    for (const mark of stack.marks) for (const cell of mark.cells) grey.data[cell] = 255;
  }
}

export type Area = { x0: number; y0: number; x1: number; y1: number };

/** Finds the lines of text on a cleaned page, from the shapes of the ink. */
export function findLines(page: HTMLCanvasElement): Area[] {
  const all = marks(toGrey(page)).filter((mark) => mark.cells.length > 12);
  const tall = (mark: Area) => mark.y1 - mark.y0 + 1;
  const heights = all.map(tall).filter((value) => value >= 9).sort((a, b) => a - b);
  const usual = heights[Math.floor(heights.length / 2)] ?? 0;
  if (!usual) return [];
  const body = all
    .filter((mark) => tall(mark) > usual * 0.4 && tall(mark) < usual * 3 && mark.x1 - mark.x0 < usual * 14)
    .sort((a, b) => a.x0 - b.x0);

  const lines: (Area & { last: Area; count: number })[] = [];
  for (const mark of body) {
    let best: (typeof lines)[number] | null = null;
    let bestShare = 0.45;
    for (const line of lines) {
      const last = line.last;
      const size = Math.max(tall(last), tall(mark));
      if (mark.x0 - line.x1 > size * 1.8 || tall(mark) > tall(last) * 1.9 || tall(last) > tall(mark) * 1.9) continue;
      const shared = Math.min(last.y1, mark.y1) - Math.max(last.y0, mark.y0);
      const share = shared / Math.min(tall(last), tall(mark));
      if (share > bestShare) {
        best = line;
        bestShare = share;
      }
    }
    if (best) {
      best.x1 = Math.max(best.x1, mark.x1);
      best.y0 = Math.min(best.y0, mark.y0);
      best.y1 = Math.max(best.y1, mark.y1);
      best.last = mark;
      best.count++;
    } else lines.push({ x0: mark.x0, y0: mark.y0, x1: mark.x1, y1: mark.y1, last: mark, count: 1 });
  }
  /* Dots, commas and letters caught on the line below still belong at the ends. */
  for (const line of lines) {
    const size = tall(line);
    for (const mark of all) {
      const shared = Math.min(line.y1, mark.y1) - Math.max(line.y0, mark.y0);
      if (shared < Math.min(size, tall(mark)) * 0.6 || tall(mark) > size * 2.5) continue;
      if (mark.x0 > line.x1 && mark.x0 - line.x1 < size * 0.6) line.x1 = mark.x1;
      if (mark.x1 < line.x0 && line.x0 - mark.x1 < size * 0.3 && mark.x1 - mark.x0 < size * 2) line.x0 = mark.x0;
    }
  }
  const areas: Area[] = [];
  const found = lines.filter((line) => line.count > 2 || line.x1 - line.x0 > usual * 2);
  for (const { x0, y0, x1, y1 } of found.sort((a, b) => b.x1 - b.x0 - (a.x1 - a.x0))) {
    const area = { x0, y0, x1, y1 };
    /* Pieces of one line become one line. */
    const same = areas.find((other) => {
      if (x0 >= other.x0 && x1 <= other.x1 && y0 >= other.y0 - 4 && y1 <= other.y1 + 4) return true;
      const shared = Math.min(other.y1, y1) - Math.max(other.y0, y0);
      const size = Math.min(tall(other), tall(area));
      const gap = Math.max(other.x0, x0) - Math.min(other.x1, x1);
      return shared > size * 0.65 && gap < size * 1.2 && Math.max(tall(other), tall(area)) < size * 2;
    });
    if (!same) areas.push(area);
    else {
      same.x0 = Math.min(same.x0, x0);
      same.x1 = Math.max(same.x1, x1);
    }
  }
  return areas.sort((a, b) => a.y0 - b.y0);
}

/** One line of text on its own, at the size the reader likes best. */
export function cutLine(page: HTMLCanvasElement, area: Area, bold = false) {
  const tall = area.y1 - area.y0;
  const edge = tall * 0.25;
  const scale = Math.max(0.3, Math.min(3, 52 / tall));
  const canvas = makeCanvas((area.x1 - area.x0 + edge * 2) * scale + 30, (tall + edge * 2) * scale + 20);
  const context = context2d(canvas);
  context.fillStyle = "#fff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(
    page,
    area.x0 - edge, area.y0 - edge, area.x1 - area.x0 + edge * 2, tall + edge * 2,
    15, 10, canvas.width - 30, canvas.height - 20,
  );
  if (bold) {
    /* Drop pale leftovers, such as highlighter pen, and darken the ink. */
    const grey = toGrey(canvas);
    grey.data.forEach((value, k) => (grey.data[k] = ((value - 45) / 75) * 255));
    return toCanvas(grey);
  }
  return canvas;
}

function tidy(source: HTMLCanvasElement, cutOut: boolean) {
  const grey = blankCodes(evenLight(source));
  removeRules(grey, true);
  removeRules(grey, false);
  if (cutOut) removeRim(grey);
  removeSideways(grey);
  const slope = textSlope(grey);
  const canvas = toCanvas(grey);
  return { page: slope ? rotate(canvas, -slope) : canvas, turned: slope !== 0 };
}

export async function prepareImage(file: Blob): Promise<Prepared> {
  const bitmap = await createImageBitmap(file);
  const limit = Math.min(1, 3200 / Math.max(bitmap.width, bitmap.height));
  const source = resize(bitmap, bitmap.width * limit, bitmap.height * limit);
  bitmap.close();

  const longSide = Math.max(source.width, source.height);
  const quad = findPage(source);
  if (!quad) {
    const scale = Math.min(3, Math.max(1, 2400 / longSide));
    const plain = resize(source, source.width * scale, source.height * scale);
    const { page, turned } = tidy(plain, false);
    return { page, around: null, plain: turned ? null : plain };
  }

  const { page } = tidy(flatten(source, quad, 2200), true);
  const scale = Math.min(2, 2000 / longSide);
  const rest = resize(source, source.width * scale, source.height * scale);
  const context = context2d(rest);
  context.fillStyle = "#fff";
  context.beginPath();
  quad.forEach((p) => context.lineTo(p.x * scale, p.y * scale));
  context.fill();
  return { page, around: rest, plain: null };
}
