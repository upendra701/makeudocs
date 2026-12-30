import type { PDFPageProxy } from "pdfjs-dist";

type PdfJs = typeof import("pdfjs-dist");
type Matrix = [number, number, number, number, number, number];

export type Box = { x0: number; y0: number; x1: number; y1: number };

export type TextStyle = {
  font: string;
  size: number;
  bold: boolean;
  italic: boolean;
  /** Hex colour without the "#". */
  color: string;
  underline: boolean;
  link: string | null;
  shade: string | null;
};

/** A piece of text on one line. All positions are measured from the top left. */
export type TextItem = TextStyle & {
  text: string;
  x0: number;
  x1: number;
  baseline: number;
  rtl: boolean;
  /** Invisible text, such as the text layer behind a scanned page. */
  hidden: boolean;
};

/** A straight horizontal or vertical line. */
export type Rule = Box & { horizontal: boolean; color: string };
export type Fill = Box & { color: string };
export type Graphic = Box & { raster: boolean };

/** Text at an angle, such as a "DRAFT" stamp. Word gets it as a picture. */
export type RotatedText = Box & {
  style: TextStyle;
  text: string;
  /** Start of the text and its direction in radians. */
  x: number;
  y: number;
  angle: number;
  length: number;
  opacity: number;
};

export type PageContent = {
  /** Extra turn in degrees that makes most of the text upright. */
  rotation: number;
  rotatedTexts: RotatedText[];
  width: number;
  height: number;
  items: TextItem[];
  rules: Rule[];
  fills: Fill[];
  graphics: Graphic[];
};

type Glyph = {
  char: string;
  x0: number;
  x1: number;
  y: number;
  color: string;
  opacity: number;
  hidden: boolean;
};

type GraphicsState = {
  matrix: Matrix;
  clip: Box;
  fill: string | null;
  stroke: string | null;
  opacity: number;
  renderMode: number;
  fontSize: number;
  fontScale: number;
  charSpacing: number;
  wordSpacing: number;
  horizontalScale: number;
  leading: number;
  rise: number;
};

const THIN = 3;

const multiply = (m: Matrix, n: Matrix): Matrix => [
  m[0] * n[0] + m[1] * n[2],
  m[0] * n[1] + m[1] * n[3],
  m[2] * n[0] + m[3] * n[2],
  m[2] * n[1] + m[3] * n[3],
  m[4] * n[0] + m[5] * n[2] + n[4],
  m[4] * n[1] + m[5] * n[3] + n[5],
];

const applyTo = (m: Matrix, x: number, y: number): [number, number] => [
  m[0] * x + m[2] * y + m[4],
  m[1] * x + m[3] * y + m[5],
];

function transformBox(m: Matrix, x0: number, y0: number, x1: number, y1: number): Box {
  const points = [
    applyTo(m, x0, y0),
    applyTo(m, x1, y0),
    applyTo(m, x0, y1),
    applyTo(m, x1, y1),
  ];
  const xs = points.map((point) => point[0]);
  const ys = points.map((point) => point[1]);
  return {
    x0: Math.min(...xs),
    y0: Math.min(...ys),
    x1: Math.max(...xs),
    y1: Math.max(...ys),
  };
}

const intersect = (a: Box, b: Box): Box => ({
  x0: Math.max(a.x0, b.x0),
  y0: Math.max(a.y0, b.y0),
  x1: Math.min(a.x1, b.x1),
  y1: Math.min(a.y1, b.y1),
});

const toHex = (color: unknown): string | null =>
  typeof color === "string" && /^#[0-9a-f]{6}$/i.test(color)
    ? color.slice(1).toUpperCase()
    : null;

export function luminance(color: string): number {
  const value = parseInt(color, 16);
  return (
    (0.299 * (value >> 16) +
      0.587 * ((value >> 8) & 255) +
      0.114 * (value & 255)) /
    255
  );
}

const squash = (text: string) => text.normalize("NFKC").replace(/\s+/g, "");

const KNOWN_FONTS: [RegExp, string][] = [
  [/^(times|tinos|nimbusrom|texgyretermes)/i, "Times New Roman"],
  [/^(arial|helvetica|liberationsans|arimo|nimbussan)/i, "Arial"],
  [/^(courier|cousine|liberationmono|nimbusmono)/i, "Courier New"],
  [/^(calibri|carlito)/i, "Calibri"],
  [/^(cambria|caladea)/i, "Cambria"],
  [/^(cm|sfrm|lmroman|latinmodern)/i, "Cambria"],
  [/^(symbol|wingdings|zapfdingbats|emptyfont|glyphless)/i, ""],
];

/** Turns names such as "ABCDEF+TimesNewRomanPS-BoldMT" into a Word font. */
function getFont(rawName: string, fallback: string) {
  const name = rawName.replace(/^[A-Z]{6}\+/, "");
  const bold = /bold|black|heavy|semibold|demi|[-,]bd/i.test(name);
  const italic = /italic|oblique|[-,]it$/i.test(name);
  const fallbackFont = /mono/i.test(fallback)
    ? "Courier New"
    : /sans/i.test(fallback)
      ? "Arial"
      : "Times New Roman";
  const known = KNOWN_FONTS.find(([pattern]) => pattern.test(name));

  if (known) {
    const light = /^calibri-?light/i.test(name) ? "Calibri Light" : known[1];
    return { font: light, bold, italic };
  }

  const family = name
    .split(/[-,]/)[0]
    .replace(/(PS)?MT$/, "")
    .replace(/(Bold|Italic|Oblique|Regular)+$/i, "")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/_/g, " ")
    .trim();

  return {
    font: /^[A-Za-z][A-Za-z0-9 ]{2,40}$/.test(family) && !/^g d\d/.test(family)
      ? family
      : fallbackFont,
    bold,
    italic,
  };
}

/** Collects letters, lines, filled areas and pictures from the page drawing. */
async function readDrawing(
  pdfjs: PdfJs,
  page: PDFPageProxy,
  base: Matrix,
  pageBox: Box
) {
  const { OPS } = pdfjs;
  const { fnArray, argsArray } = await page.getOperatorList({
    // Form fields are read separately.
    annotationMode: pdfjs.AnnotationMode.DISABLE,
  });
  const glyphs: Glyph[] = [];
  const rules: Rule[] = [];
  const fills: Fill[] = [];
  const graphics: Graphic[] = [];

  let state: GraphicsState = {
    matrix: base,
    clip: pageBox,
    fill: "000000",
    stroke: "000000",
    opacity: 1,
    renderMode: 0,
    fontSize: 1,
    fontScale: 0.001,
    charSpacing: 0,
    wordSpacing: 0,
    horizontalScale: 1,
    leading: 0,
    rise: 0,
  };
  const stack: GraphicsState[] = [];
  let textMatrix: Matrix = [1, 0, 0, 1, 0, 0];
  let lineX = 0;
  let lineY = 0;
  let x = 0;
  let clipNext = false;

  const save = () => stack.push({ ...state });
  const restore = () => {
    state = stack.pop() ?? state;
  };

  const addGraphic = (box: Box, raster: boolean) => {
    const visible = intersect(box, state.clip);
    if (visible.x1 - visible.x0 > 0.5 && visible.y1 - visible.y0 > 0.5) {
      graphics.push({ ...visible, raster });
    }
  };

  const addRule = (box: Box, color: string | null) => {
    const visible = intersect(box, {
      x0: state.clip.x0 - 1,
      y0: state.clip.y0 - 1,
      x1: state.clip.x1 + 1,
      y1: state.clip.y1 + 1,
    });
    const width = visible.x1 - visible.x0;
    const height = visible.y1 - visible.y0;
    if (width < 0 || height < 0 || !color || luminance(color) > 0.97) return;
    if (Math.max(width, height) < 1.5) return;
    rules.push({ ...visible, horizontal: width >= height, color });
  };

  const addPath = (operation: number, data: ArrayLike<number>) => {
    const strokes = (
      [OPS.stroke, OPS.closeStroke, OPS.fillStroke, OPS.eoFillStroke,
        OPS.closeFillStroke, OPS.closeEOFillStroke] as number[]
    ).includes(operation);
    const fillsArea = (
      [OPS.fill, OPS.eoFill, OPS.fillStroke, OPS.eoFillStroke,
        OPS.closeFillStroke, OPS.closeEOFillStroke] as number[]
    ).includes(operation);
    if (!strokes && !fillsArea) return;

    let points: [number, number][] = [];
    let curved = false;

    const finish = () => {
      if (points.length < 2) return;
      const xs = points.map((point) => point[0]);
      const ys = points.map((point) => point[1]);
      const box = {
        x0: Math.min(...xs),
        y0: Math.min(...ys),
        x1: Math.max(...xs),
        y1: Math.max(...ys),
      };
      const straight =
        !curved &&
        points.every(
          (point, index) =>
            index === 0 ||
            Math.abs(point[0] - points[index - 1][0]) < 0.5 ||
            Math.abs(point[1] - points[index - 1][1]) < 0.5
        );

      if (!straight) {
        addGraphic(
          { x0: box.x0 - 0.5, y0: box.y0 - 0.5, x1: box.x1 + 0.5, y1: box.y1 + 0.5 },
          false
        );
        return;
      }

      const isRectangle = points.length === 4 || points.length === 5;
      if (fillsArea && points.length > 2) {
        if (box.x1 - box.x0 < THIN || box.y1 - box.y0 < THIN) {
          addRule(box, state.fill);
        } else if (!isRectangle || !state.fill) {
          addGraphic(box, false);
        } else if (luminance(state.fill) < 0.985) {
          const visible = intersect(box, state.clip);
          if (visible.x1 > visible.x0 && visible.y1 > visible.y0) {
            fills.push({ ...visible, color: state.fill });
          }
        }
      }

      if (strokes) {
        for (let i = 1; i < points.length; i++) {
          const [a, b] = [points[i - 1], points[i]];
          addRule(
            {
              x0: Math.min(a[0], b[0]),
              y0: Math.min(a[1], b[1]),
              x1: Math.max(a[0], b[0]),
              y1: Math.max(a[1], b[1]),
            },
            state.stroke
          );
        }
      }
    };

    for (let i = 0; i < data.length; ) {
      const command = data[i++];
      if (command === 0) {
        finish();
        points = [applyTo(state.matrix, data[i], data[i + 1])];
        curved = false;
        i += 2;
      } else if (command === 1) {
        points.push(applyTo(state.matrix, data[i], data[i + 1]));
        i += 2;
      } else if (command === 2 || command === 3) {
        const count = command === 2 ? 3 : 2;
        for (let k = 0; k < count; k++, i += 2) {
          points.push(applyTo(state.matrix, data[i], data[i + 1]));
        }
        curved = true;
      } else if (points.length) {
        const [first, last] = [points[0], points[points.length - 1]];
        if (first[0] !== last[0] || first[1] !== last[1]) points.push(first);
      }
    }
    finish();
  };

  const showText = (parts: unknown) => {
    if (!Array.isArray(parts)) return;
    const matrix = multiply(textMatrix, state.matrix);
    const hidden = state.renderMode === 3 || state.renderMode === 7;
    const color =
      (state.renderMode === 1 ? state.stroke : state.fill) ?? "000000";

    for (const part of parts) {
      if (typeof part === "number") {
        x -= (part / 1000) * state.fontSize * state.horizontalScale;
        continue;
      }
      if (!part) continue;
      const glyph = part as { unicode: string; width: number; isSpace: boolean };
      const advance =
        (glyph.width * state.fontScale * state.fontSize +
          state.charSpacing +
          (glyph.isSpace ? state.wordSpacing : 0)) *
        state.horizontalScale;
      const char = squash(glyph.unicode ?? "");
      if (char) {
        const [x0, y] = applyTo(matrix, x, lineY + state.rise);
        const [x1] = applyTo(matrix, x + advance, lineY + state.rise);
        // Joined letters such as "fi" count as separate letters.
        const chars = [...char];
        const step = (x1 - x0) / chars.length;
        chars.forEach((single, index) =>
          glyphs.push({
            char: single,
            x0: x0 + step * index,
            x1: x0 + step * (index + 1),
            y,
            color,
            opacity: state.opacity,
            hidden,
          })
        );
      }
      x += advance;
    }
  };

  const nextLine = (dx: number, dy: number) => {
    lineX += dx;
    lineY += dy;
    x = lineX;
  };

  for (let index = 0; index < fnArray.length; index++) {
    const args = argsArray[index] ?? [];

    switch (fnArray[index]) {
      case OPS.save:
      case OPS.beginGroup:
        save();
        break;
      case OPS.restore:
      case OPS.endGroup:
      case OPS.paintFormXObjectEnd:
        restore();
        break;
      case OPS.transform:
        state.matrix = multiply(args as Matrix, state.matrix);
        break;
      case OPS.paintFormXObjectBegin: {
        save();
        const [matrix, box] = args as [Matrix | null, number[] | null];
        if (matrix) state.matrix = multiply(matrix, state.matrix);
        if (box) {
          state.clip = intersect(
            state.clip,
            transformBox(state.matrix, box[0], box[1], box[2], box[3])
          );
        }
        break;
      }
      case OPS.setGState:
        for (const [key, value] of (args[0] ?? []) as [string, unknown][]) {
          if (key === "ca" && typeof value === "number") state.opacity = value;
        }
        break;
      case OPS.setFillRGBColor:
        state.fill = toHex(args[0]);
        break;
      case OPS.setStrokeRGBColor:
        state.stroke = toHex(args[0]);
        break;
      case OPS.setFillColorN:
      case OPS.setFillTransparent:
        state.fill = null;
        break;
      case OPS.setStrokeColorN:
      case OPS.setStrokeTransparent:
        state.stroke = null;
        break;
      case OPS.clip:
      case OPS.eoClip:
        clipNext = true;
        break;
      case OPS.constructPath: {
        const [operation, [data], bounds] = args as [
          number,
          [ArrayLike<number> | null],
          ArrayLike<number> | null,
        ];
        if (data && typeof data.length === "number") addPath(operation, data);
        if (clipNext && bounds) {
          state.clip = intersect(
            state.clip,
            transformBox(state.matrix, bounds[0], bounds[1], bounds[2], bounds[3])
          );
        }
        clipNext = false;
        break;
      }
      case OPS.beginText:
        textMatrix = [1, 0, 0, 1, 0, 0];
        x = lineX = lineY = 0;
        break;
      case OPS.setFont: {
        const [fontName, size] = args as [string, number];
        state.fontSize = size;
        const font = page.commonObjs.has(fontName)
          ? page.commonObjs.get(fontName)
          : null;
        state.fontScale = Math.abs(font?.fontMatrix?.[0] || 0.001);
        break;
      }
      case OPS.setTextRenderingMode:
        state.renderMode = args[0];
        break;
      case OPS.setCharSpacing:
        state.charSpacing = args[0];
        break;
      case OPS.setWordSpacing:
        state.wordSpacing = args[0];
        break;
      case OPS.setHScale:
        state.horizontalScale = args[0] / 100;
        break;
      case OPS.setTextRise:
        state.rise = args[0];
        break;
      case OPS.setLeading:
        state.leading = -args[0];
        break;
      case OPS.setTextMatrix:
        textMatrix = Array.from(args[0] as ArrayLike<number>) as Matrix;
        x = lineX = lineY = 0;
        break;
      case OPS.setLeadingMoveText:
        state.leading = args[1];
        nextLine(args[0], args[1]);
        break;
      case OPS.moveText:
        nextLine(args[0], args[1]);
        break;
      case OPS.nextLine:
        nextLine(0, state.leading);
        break;
      case OPS.showText:
      case OPS.showSpacedText:
        showText(args[0]);
        break;
      case OPS.paintImageXObject:
      case OPS.paintInlineImageXObject:
      case OPS.paintImageMaskXObject:
        addGraphic(transformBox(state.matrix, 0, 0, 1, 1), true);
        break;
      case OPS.paintSolidColorImageMask: {
        const box = transformBox(state.matrix, 0, 0, 1, 1);
        if (box.x1 - box.x0 < THIN || box.y1 - box.y0 < THIN) {
          addRule(box, state.fill);
        } else {
          addGraphic(box, false);
        }
        break;
      }
      case OPS.paintImageXObjectRepeat:
      case OPS.paintImageMaskXObjectRepeat: {
        const isMask = fnArray[index] === OPS.paintImageMaskXObjectRepeat;
        const [scaleX, skewX, skewY, scaleY] = isMask
          ? args.slice(1, 5)
          : [args[1], 0, 0, args[2]];
        const positions = (isMask ? args[5] : args[3]) as ArrayLike<number>;
        for (let i = 0; positions && i < positions.length; i += 2) {
          addGraphic(
            transformBox(
              multiply(
                [scaleX, skewX, skewY, scaleY, positions[i], positions[i + 1]],
                state.matrix
              ),
              0, 0, 1, 1
            ),
            true
          );
        }
        break;
      }
      case OPS.paintInlineImageXObjectGroup:
      case OPS.paintImageMaskXObjectGroup: {
        const entries = (
          fnArray[index] === OPS.paintInlineImageXObjectGroup ? args[1] : args[0]
        ) as { transform?: Matrix }[];
        for (const entry of entries ?? []) {
          if (!entry.transform) continue;
          addGraphic(
            transformBox(multiply(entry.transform, state.matrix), 0, 0, 1, 1),
            true
          );
        }
        break;
      }
    }
  }

  return { glyphs, rules, fills, graphics };
}

let measuringContext: CanvasRenderingContext2D | null = null;

function measureText(text: string, font: string): number {
  measuringContext ??= document.createElement("canvas").getContext("2d");
  if (!measuringContext) return 0;
  measuringContext.font = `100px "${font}", sans-serif`;
  return measuringContext.measureText(text).width / 100;
}

/** Finds the turn that makes most of the text on a page read from left to right. */
function findRotation(matrices: { matrix: Matrix; length: number }[]): number {
  const turns = [0, 0, 0, 0];
  for (const { matrix, length } of matrices) {
    const angle = Math.atan2(matrix[1], matrix[0]);
    const quarter = Math.round(angle / (Math.PI / 2));
    if (Math.abs(angle - (quarter * Math.PI) / 2) < 0.1) {
      turns[(4 - quarter) % 4] += length;
    }
  }
  const total = turns.reduce((sum, value) => sum + value, 0);
  return Math.max(0, turns.findIndex((value) => value > total * 0.6)) * 90;
}

/** Reads the content of one page in a form that can be arranged into Word. */
export async function readPage(
  pdfjs: PdfJs,
  page: PDFPageProxy
): Promise<PageContent> {
  const textContent = await page.getTextContent();
  const unturned = page.getViewport({ scale: 1 }).transform as Matrix;
  const rotation = findRotation(
    textContent.items.flatMap((entry) =>
      "str" in entry && entry.str.trim()
        ? [{ matrix: multiply(entry.transform as Matrix, unturned), length: entry.str.length }]
        : []
    )
  );
  const viewport = page.getViewport({
    scale: 1,
    rotation: (page.rotate + rotation) % 360,
  });
  const { width, height } = viewport;
  const base = viewport.transform as Matrix;
  const pageBox = { x0: 0, y0: 0, x1: width, y1: height };

  const drawing = await readDrawing(pdfjs, page, base, pageBox);
  const annotations = await page.getAnnotations();

  const links: (Box & { url: string })[] = [];
  const items: TextItem[] = [];
  const rotatedTexts: RotatedText[] = [];

  for (const annotation of annotations) {
    if (!annotation.rect) continue;
    const [a, b, c, d] = annotation.rect as number[];
    const box = transformBox(base, a, b, c, d);

    if (annotation.subtype === "Link" && annotation.url) {
      links.push({ ...box, url: annotation.url });
    } else if (annotation.subtype === "Widget") {
      let text = "";
      if (annotation.checkBox || annotation.radioButton) {
        const value = annotation.checkBox
          ? annotation.exportValue
          : annotation.buttonValue;
        text = annotation.fieldValue === value ? "☒" : "☐";
      } else if (["Tx", "Ch"].includes(annotation.fieldType)) {
        text = [annotation.fieldValue ?? ""].flat().join(", ").trim();
      }
      if (!text) continue;
      const size = Math.min(11, Math.max(7, (box.y1 - box.y0) * 0.7));
      for (const [index, line] of text.split(/\r\n?|\n/).entries()) {
        items.push({
          text: line,
          x0: box.x0 + 2,
          x1: Math.min(box.x1, box.x0 + 2 + line.length * size * 0.5),
          baseline: Math.min(box.y0 + size * 1.2, (box.y0 + box.y1) / 2 + size * 0.35) + index * size * 1.2,
          font: "Arial",
          size,
          bold: false,
          italic: false,
          color: "000000",
          underline: false,
          link: null,
          shade: null,
          rtl: false,
          hidden: false,
        });
      }
    }
  }

  const fonts = new Map<string, ReturnType<typeof getFont>>();
  const rawNames = new Map<string, string>();
  for (const [name, style] of Object.entries(textContent.styles)) {
    const font = page.commonObjs.has(name) ? page.commonObjs.get(name) : null;
    fonts.set(name, getFont(font?.name ?? "", style.fontFamily));
    rawNames.set(name, font?.name ?? "");
  }

  const glyphRows = new Map<number, Glyph[]>();
  for (const glyph of drawing.glyphs) {
    const key = Math.round(glyph.y);
    const row = glyphRows.get(key);
    if (row) row.push(glyph);
    else glyphRows.set(key, [glyph]);
  }

  // Fills that only cover part of a line are highlighted words, not tables.
  const highlights: Fill[] = [];
  const seen = new Set<string>();

  for (const entry of textContent.items) {
    if (!("str" in entry) || !entry.str.trim()) continue;

    const matrix = multiply(entry.transform as Matrix, base);
    const style = fonts.get(entry.fontName) ?? getFont("", "sans-serif");
    const size = Math.hypot(matrix[2], matrix[3]) || 1;
    const upright = Math.abs(matrix[1]) < 0.01 * size && matrix[0] > 0;
    const x0 = matrix[4];
    const baseline = matrix[5];
    const x1 = upright ? x0 + entry.width : x0 + entry.str.length * size * 0.5;

    if (x1 < 0 || x0 > width || baseline < 0 || baseline > height + size) continue;

    // Some programs draw text twice to make it look bold.
    const key = `${entry.str}|${Math.round(x0)}|${Math.round(baseline)}`;
    if (seen.has(key)) continue;
    seen.add(key);

    const item: TextItem = {
      ...style,
      text: entry.str,
      size,
      x0,
      x1,
      baseline,
      color: "000000",
      underline: false,
      link: null,
      shade: null,
      rtl: entry.dir === "rtl",
      hidden: false,
    };

    if (Math.abs(matrix[1]) > 0.1 * size || matrix[0] < 0) {
      const glyph = drawing.glyphs.find(
        (other) => Math.abs(other.x0 - x0) < 1 && Math.abs(other.y - baseline) < 1
      );
      if (!glyph?.hidden) {
        const angle = Math.atan2(matrix[1], matrix[0]);
        const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
        // From just below the letters to just above them.
        const area = transformBox(
          [cos, sin, -sin, cos, x0, baseline],
          0, -size, entry.width, size * 0.3
        );
        rotatedTexts.push({
          ...area,
          style: { ...item, color: glyph?.color ?? "000000" },
          text: entry.str,
          x: x0,
          y: baseline,
          angle,
          length: entry.width,
          opacity: glyph?.opacity ?? 1,
        });
        continue;
      }
    }

    const center = (glyph: Glyph) => (glyph.x0 + glyph.x1) / 2;
    const rowGlyphs = [-1, 0, 1]
      .flatMap((offset) => glyphRows.get(Math.round(baseline) + offset) ?? [])
      .filter((glyph) => Math.abs(glyph.y - baseline) < 1);
    const row = rowGlyphs.filter(
      (glyph) => center(glyph) > x0 - 0.5 && center(glyph) < x1 + 0.5
    );
    if (upright && row.length) {
      item.color = row[0].color;
      item.hidden = row[0].hidden;
    }

    if (item.hidden) {
      item.color = "000000";
      item.font = "";

      // The reported width can be too short, so follow the letters instead.
      const wanted = squash(item.text);
      let found = "";
      for (const glyph of rowGlyphs) {
        if (glyph.x0 < x0 - 0.5 || found.length >= wanted.length) continue;
        found += glyph.char;
        if (wanted.startsWith(found)) item.x1 = Math.max(item.x1, glyph.x1);
      }

      if (/^EmptyFont$/.test(rawNames.get(entry.fontName) ?? "")) {
        // Made by MakeUdocs Word to PDF, which stores the height of the line.
        item.size = size / 1.22;
      } else {
        const natural = measureText(item.text, "Calibri");
        if (natural > 0) item.size = Math.min(size * 1.1, entry.width / natural);
      }
    }

    for (const fill of drawing.fills) {
      const fillHeight = fill.y1 - fill.y0;
      if (
        fillHeight < size * 1.7 &&
        fill.y0 < baseline - size * 0.4 &&
        fill.y1 > baseline &&
        fill.x1 - fill.x0 < width * 0.6 &&
        fill.x0 < x1 &&
        fill.x1 > x0 &&
        (fill.x0 > x0 + size || fill.x1 < x1 - size) &&
        !highlights.includes(fill)
      ) {
        highlights.push(fill);
      }
    }

    const decorate = (glyph: { x0: number; x1: number }) => {
      const middle = (glyph.x0 + glyph.x1) / 2;
      const underline = drawing.rules.some(
        (rule) =>
          rule.horizontal &&
          rule.y0 > baseline &&
          rule.y0 < baseline + size * 0.3 &&
          rule.x0 <= middle &&
          rule.x1 >= middle &&
          // A line that runs far past the text belongs to a table or heading.
          rule.x0 > x0 - size &&
          rule.x1 < x1 + size
      );
      const link =
        links.find(
          (area) =>
            middle > area.x0 &&
            middle < area.x1 &&
            baseline > area.y0 &&
            baseline - size * 0.3 < area.y1
        )?.url ?? null;
      const shade =
        highlights.find(
          (fill) =>
            middle > fill.x0 &&
            middle < fill.x1 &&
            baseline > fill.y0 &&
            baseline <= fill.y1
        )?.color ?? null;
      return { underline, link, shade };
    };

    const letters = [...item.text].filter((char) => squash(char));
    const matches =
      upright &&
      !item.rtl &&
      row.map((glyph) => glyph.char).join("") === squash(item.text) &&
      letters.length === row.length;

    if (!matches) {
      Object.assign(item, decorate(item));
      items.push(item);
      continue;
    }

    // Split the text wherever its colour, link or underline changes.
    let current: TextItem | null = null;
    let letter = 0;
    let space = "";
    for (const char of item.text) {
      if (!squash(char)) {
        space += char;
        continue;
      }
      const glyph = row[letter++];
      const look = decorate(glyph);
      const color: string = item.hidden ? item.color : glyph.color;
      if (
        !current ||
        current.color !== color ||
        current.underline !== look.underline ||
        current.link !== look.link ||
        current.shade !== look.shade
      ) {
        // Spaces between two styles stay plain, so underlines end with the word.
        const last = items[items.length - 1];
        if (current && last && look.underline) last.text += space;
        const start: string = current && !look.underline ? space : "";
        current = { ...item, ...look, color, text: start, x0: glyph.x0 };
        items.push(current);
      } else {
        current.text += space;
      }
      space = "";
      current.text += char;
      current.x1 = glyph.x1;
    }
  }

  const underlined = items.filter((item) => item.underline);
  const rules = drawing.rules.filter(
    (rule) =>
      !(
        rule.horizontal &&
        underlined.some(
          (item) =>
            rule.y0 > item.baseline &&
            rule.y0 < item.baseline + item.size * 0.3 &&
            rule.x0 < item.x1 &&
            rule.x1 > item.x0
        )
      )
  );

  return {
    rotation,
    rotatedTexts,
    width,
    height,
    items,
    rules,
    fills: drawing.fills.filter((fill) => !highlights.includes(fill)),
    graphics: drawing.graphics,
  };
}
