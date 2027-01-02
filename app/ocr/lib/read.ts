/*
 * Reads the text in a picture with Tesseract, in the browser. The picture is
 * cleaned up first (see prepare.ts), then words the reader is unsure about
 * are dropped instead of being shown as junk.
 */

import { cutLine, findLines, prepareImage } from "./prepare";

export type ReadResult = { text: string; confidence: number };

type Box = { x0: number; y0: number; x1: number; y1: number };
export type Word = { text: string; confidence: number; bbox: Box };
export type Line = { words: Word[]; bbox: Box };
type Worker = {
  setParameters: (values: Record<string, string>) => Promise<unknown>;
  recognize: (image: HTMLCanvasElement) => Promise<{ data: { lines?: Line[] } }>;
  terminate: () => Promise<unknown>;
};
type Tesseract = {
  createWorker: (
    languages: string,
    engine: number,
    options: { logger?: (message: { status: string; progress: number }) => void },
  ) => Promise<Worker>;
};

declare global {
  interface Window {
    Tesseract?: Tesseract;
  }
}

let loading: Promise<Tesseract> | null = null;

function loadTesseract() {
  loading ??= new Promise<Tesseract>((resolve, reject) => {
    if (window.Tesseract) return resolve(window.Tesseract);
    const fail = () => {
      loading = null;
      reject(new Error("The text reader could not be loaded. Check your internet connection and try again."));
    };
    const script = document.createElement("script");
    script.src = "https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js";
    script.async = true;
    script.onload = () => (window.Tesseract ? resolve(window.Tesseract) : fail());
    script.onerror = fail;
    document.head.appendChild(script);
  });
  return loading;
}

/** How much of box `a` lies inside box `b`. */
function inside(a: Box, b: Box) {
  const wide = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0);
  const tall = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0);
  return wide <= 0 || tall <= 0 ? 0 : (wide * tall) / Math.max(1, (a.x1 - a.x0) * (a.y1 - a.y0));
}

const letters = (text: string) => text.match(/[\p{L}\p{N}]/gu)?.length ?? 0;

/** Words that mix Latin and Indian letters are misreadings. */
function mixed(text: string) {
  return /[\u0900-\u0D7F]/.test(text) && /[A-Za-z0-9]/.test(text);
}

/** Adjusts how far to trust a word, going by what it looks like. */
function rate(word: Word): Word {
  if (mixed(word.text)) return { ...word, confidence: 0 };
  /* Web and email addresses are not in the dictionary, so they always score low. */
  if (/^[\w.@-]+\.(com|in|org|net|edu|gov)\b/i.test(word.text)) return { ...word, confidence: Math.min(99, word.confidence + 30) };
  return word;
}

/** Keeps the lines that look like real text, without their doubtful edges. */
export function keepGoodLines(lines: Line[], strict: boolean): Line[] {
  const kept: Line[] = [];
  for (const line of lines) {
    const words = line.words.map(rate).filter((word, i, list) => {
      if (!word.text.trim()) return false;
      /* Icons come back as short mixes of letters and symbols. */
      if (word.text !== "@" && letters(word.text) < 3 && /[^\p{L}\p{M}\p{N}.,:;/()-]/u.test(word.text) && word.confidence < 85) return false;
      const before = list[i - 1];
      return !before || before.text !== word.text || inside(word.bbox, before.bbox) < 0.5;
    });
    const sure = (word: Word) => {
      const size = letters(word.text);
      if (/^[5SDCW]\/[0O]$/.test(word.text)) return true;
      if (/^[IAa]$/.test(word.text)) return word.confidence >= 50;
      return size > 0 && word.confidence >= (size > 4 ? 33 : size > 2 ? 45 : 65);
    };
    /* A lone capital I is often taken for a bracket or a bar. */
    if (words.length > 1 && /^[[|l]$/.test(words[0].text) && /^[a-z]/.test(words[1].text)) words[0] = { ...words[0], text: "I", confidence: 60 };
    /* Specks and borders read as short doubtful "words" at either end. */
    while (words.length && !sure(words[0])) words.shift();
    while (words.length && !sure(words[words.length - 1]) && !/^[-–—:;,.!?)\]]+$/.test(words[words.length - 1].text)) words.pop();
    const size = words.reduce((sum, word) => sum + letters(word.text), 0);
    if (!size) continue;
    const average = words.reduce((sum, word) => sum + word.confidence * letters(word.text), 0) / size;
    if (average < (strict ? 80 : size < 4 ? 75 : 58) || (strict && size < 4)) continue;
    kept.push({
      words,
      bbox: {
        x0: Math.min(...words.map((word) => word.bbox.x0)),
        y0: Math.min(...words.map((word) => word.bbox.y0)),
        x1: Math.max(...words.map((word) => word.bbox.x1)),
        y1: Math.max(...words.map((word) => word.bbox.y1)),
      },
    });
  }
  return kept;
}

/** How much was read, with a little extra for being sure of it. */
function worth(line: Line) {
  return line.words.reduce((sum, { text, confidence }) => sum + letters(text) * (Math.max(0, Math.min(75, confidence) - 30) + confidence / 50), 0);
}

const count = (lines: Line[]) => lines.flatMap((line) => line.words).reduce((sum, word) => sum + letters(word.text), 0);

/** Average confidence, counted by letter. */
function sureness(lines: Line[]) {
  const sum = lines.flatMap((line) => line.words).reduce((all, word) => all + word.confidence * letters(word.text), 0);
  return sum / Math.max(1, count(lines));
}

const total = (lines: Line[]) => lines.reduce((sum, line) => sum + worth(line), 0);

/**
 * Puts a newly read line where it belongs: in place of what it replaces, or
 * above the first line that sits below it in the same column.
 */
function place(lines: Line[], line: Line, old: Line[]) {
  const rest = lines.filter((other) => !old.includes(other));
  const { x0, x1, y0, y1 } = line.bbox;
  let at = old.length ? lines.indexOf(old[0]) : rest.findIndex(({ bbox }) => bbox.y0 > (y0 + y1) / 2 && bbox.x0 < x1 && bbox.x1 > x0);
  if (at < 0) at = rest.length;
  /* A heading set further in still comes before shorter lines below it. */
  while (at > 0 && !old.length && rest[at - 1].bbox.y0 > y1 - (y1 - y0) * 0.3 && rest[at - 1].bbox.y0 - y1 < (y1 - y0) * 2) at--;
  return [...rest.slice(0, at), line, ...rest.slice(at)];
}

/** Adds the lines of `extra` that are new, or better than what was there. */
function combine(lines: Line[], extra: Line[]) {
  for (const line of extra) {
    const old = lines.filter((other) => inside(other.bbox, line.bbox) > 0.5 || inside(line.bbox, other.bbox) > 0.5);
    /* A clear reading is not swapped for one with letters missing. */
    const shorter = count([line]) < count(old) && sureness(old) >= 80;
    if (!shorter && worth(line) > total(old) * 1.02) lines = place(lines, line, old);
  }
  return lines;
}

/** Joins lines, leaving a blank line where the page has a clear gap. */
export function joinLines(lines: Line[]) {
  const heights = lines.map((line) => line.bbox.y1 - line.bbox.y0).sort((a, b) => a - b);
  const usual = heights[Math.floor(heights.length / 2)] ?? 0;
  return lines
    .map((line, i) => {
      const text = line.words.map((word) => word.text).join(" ").replace(/(\w) ?@ ?(\w)/g, "$1@$2").replace(/(^|\s)([SDCW5])\/[0O](?=\s+\p{L})/gu, (_, space, first) => `${space}${first === "5" ? "S" : first}/O`);
      const gap = i ? line.bbox.y0 - lines[i - 1].bbox.y1 : 0;
      return (i && (gap > usual * 0.9 || gap < -usual * 2) ? "\n" : "") + text;
    })
    .join("\n");
}

export async function readImage(
  file: Blob,
  languages: string,
  onProgress: (percent: number, status: string) => void,
): Promise<ReadResult> {
  onProgress(3, "Cleaning up the picture…");
  const [tesseract, { page, around, plain }] = await Promise.all([loadTesseract(), prepareImage(file)]);

  onProgress(15, "Getting the reader ready…");
  let pass = 0;
  let step = 0;
  const spans = [[30, plain ? 45 : 60], [45, 60], [60, 85], [85, 99]];
  const start = (codes: string) => tesseract.createWorker(codes, 1, {
    logger: ({ status, progress }) => {
      if (status === "recognizing text") {
        const [from, to] = spans[pass];
        onProgress(Math.round(from + (to - from) * (pass === 2 ? step : progress)), "Reading the text…");
      }
    },
  });
  const worker = await start(languages);
  /* English words read best with English alone, so mixed pages get a second opinion. */
  const english = languages === "eng" ? null : await start("eng");

  try {
    await worker.setParameters({ tessedit_pageseg_mode: "3", preserve_interword_spaces: "1" });
    let lines = keepGoodLines((await worker.recognize(page)).data.lines ?? [], false);
    if (plain) {
      /* Screenshots and posters can lose light lettering in the clean-up. */
      pass = 1;
      const asIs = keepGoodLines((await worker.recognize(plain)).data.lines ?? [], false);
      lines = total(asIs) > total(lines) ? combine(asIs, lines) : combine(lines, asIs);
    }

    /* Read again, one at a time, the lines that were missed or unclear. */
    const unclear = findLines(page)
      .filter((area) => {
        const found = lines.filter((line) => inside(line.bbox, area) > 0.5 || inside(area, line.bbox) > 0.5);
        const covered = found.reduce((sum, { bbox }) => sum + Math.min(area.x1, bbox.x1) - Math.max(area.x0, bbox.x0), 0);
        return covered < (area.x1 - area.x0) * 0.94 || found.some((line) => line.words.some((word) => word.confidence < 75));
      })
      .slice(0, 50);
    pass = 2;
    const readers = english ? [worker, english] : [worker];
    const readLine = async (area: Box, mode: string, bold: boolean) => {
      const cut = cutLine(page, area, bold);
      const tries = await Promise.all(
        readers.map(async (reader) => {
          await reader.setParameters({ tessedit_pageseg_mode: mode });
          return keepGoodLines((await reader.recognize(cut)).data.lines ?? [], false)[0];
        }),
      );
      return tries.filter((line) => line !== undefined);
    };
    for (const [i, area] of unclear.entries()) {
      step = i / unclear.length;
      const tries = await readLine(area, "7", false);
      if (!tries.some((line) => line.words.every((word) => word.confidence > 80))) tries.push(...(await readLine(area, "7", true)));
      const [line] = tries.sort((a, b) => worth(b) - worth(a));
      if (!line) continue;
      line.bbox = area;
      lines = combine(lines, [line]);
    }

    if (around) {
      /* Text beside the card or page counts only when it is clearly text. */
      pass = 3;
      await worker.setParameters({ tessedit_pageseg_mode: "11" });
      lines.push(...keepGoodLines((await worker.recognize(around)).data.lines ?? [], true));
    }
    /* A few odd letters and nothing else means a picture without text. */
    lines = lines.filter((line) => count([line]) > 2 || sureness([line]) >= 85);
    if (!lines.some((line) => count([line]) > 3) && sureness(lines) < 90) lines = [];
    onProgress(100, "");
    return { text: joinLines(lines), confidence: Math.round(sureness(lines)) };
  } finally {
    await Promise.all([worker.terminate(), english?.terminate()]);
  }
}
