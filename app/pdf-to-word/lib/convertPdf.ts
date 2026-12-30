import { arrangeDocument } from "./arrange";
import type { ParagraphBlock, Picture, WordDocument } from "./arrange";
import { readPage } from "./readPage";
import type { PageContent, RotatedText, TextItem } from "./readPage";
import { writeDocx } from "./writeDocx";
import type { EncodedPicture } from "./writeDocx";

export type ConversionMode = "editable" | "pictures";

export type ConversionResult = {
  blob: Blob;
  pageCount: number;
  /** Pages without any text to edit, such as scans. */
  picturePages: number;
  /** Pages that are a picture with invisible text, such as scans with OCR. */
  hiddenTextPages: number;
};

const PICTURE_SCALE = 2.5;
/** Keeps very large pages within the limits of phone browsers. */
const MAX_PIXELS = 14_000_000;

/** Places each page in Word as one full-page picture. */
function arrangePictures(pages: { width: number; height: number }[]): WordDocument {
  return {
    sections: pages.map(({ width, height }, pageIndex) => {
      const block: ParagraphBlock = {
        kind: "paragraph",
        runs: [],
        align: "left",
        left: 0,
        right: 0,
        firstLine: 0,
        before: 0,
        lineHeight: 1.2,
        size: 1,
        tabs: [],
        list: null,
        heading: 0,
        rtl: false,
        borderBottom: null,
        picture: null,
        floating: [
          { picture: { x0: 0, y0: 0, x1: width, y1: height, pageIndex }, behind: false },
        ],
        breakBefore: null,
      };
      return {
        width,
        height,
        margins: { left: 36, right: 36, top: 36, bottom: 36 },
        startsPage: true,
        columns: [],
        blocks: [block],
      };
    }),
    header: [],
    footer: [],
    headerTop: 18,
    footerBottom: 18,
    plainFirstPage: false,
    firstPageNumber: 1,
    font: "Calibri",
    size: 11,
  };
}

const PICTURE_ERROR = "Unable to prepare the pictures.";

const hasLargePicture = (page: PageContent) =>
  page.graphics.some(
    (graphic) =>
      (graphic.x1 - graphic.x0) * (graphic.y1 - graphic.y0) >
      page.width * page.height * 0.3
  );

function countLetters(items: TextItem[]) {
  return items.reduce((sum, item) => sum + item.text.trim().length, 0);
}

/** Draws text at an angle on a transparent picture. */
function drawRotatedText(text: RotatedText): HTMLCanvasElement {
  const scale = Math.min(
    PICTURE_SCALE,
    Math.sqrt(MAX_PIXELS / ((text.x1 - text.x0) * (text.y1 - text.y0)))
  );
  const canvas = window.document.createElement("canvas");
  canvas.width = Math.max(1, Math.ceil((text.x1 - text.x0) * scale));
  canvas.height = Math.max(1, Math.ceil((text.y1 - text.y0) * scale));
  const context = canvas.getContext("2d");
  if (!context) throw new Error(PICTURE_ERROR);

  const { style } = text;
  context.scale(scale, scale);
  context.translate(text.x - text.x0, text.y - text.y0);
  context.rotate(text.angle);
  context.font = `${style.italic ? "italic " : ""}${style.bold ? "bold " : ""}${style.size}px "${style.font}", sans-serif`;
  context.fillStyle = `#${style.color}`;
  context.globalAlpha = text.opacity;
  const natural = context.measureText(text.text).width;
  if (natural > 0 && text.length > 0) context.scale(text.length / natural, 1);
  context.fillText(text.text, 0, 0);
  return canvas;
}

const toBlob = (canvas: HTMLCanvasElement, type: string, quality?: number) =>
  new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));

export async function convertPdfToWord(
  data: Uint8Array,
  mode: ConversionMode,
  onProgress: (fraction: number) => void
): Promise<ConversionResult> {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const baseUrl = `https://unpkg.com/pdfjs-dist@${pdfjs.version}/`;
  pdfjs.GlobalWorkerOptions.workerSrc = `${baseUrl}build/pdf.worker.min.mjs`;

  const loadingTask = pdfjs.getDocument({
    data,
    wasmUrl: `${baseUrl}wasm/`,
    cMapUrl: `${baseUrl}cmaps/`,
    standardFontDataUrl: `${baseUrl}standard_fonts/`,
  });

  try {
    const pdf = await loadingTask.promise;
    const pageCount = pdf.numPages;
    let document: WordDocument;
    let picturePages = pageCount;
    let hiddenTextPages = 0;
    const rotations: number[] = [];

    if (mode === "editable") {
      const pages: PageContent[] = [];
      for (let number = 1; number <= pageCount; number++) {
        const page = await pdf.getPage(number);
        pages.push(await readPage(pdfjs, page));
        page.cleanup();
        onProgress((number / pageCount) * 0.6);
      }
      picturePages = pages.filter(
        (page) => countLetters(page.items) < 10 && hasLargePicture(page)
      ).length;
      hiddenTextPages = pages.filter((page) => {
        const letters = countLetters(page.items);
        const hidden = countLetters(page.items.filter((item) => item.hidden));
        return letters >= 10 && hidden > letters / 2 && hasLargePicture(page);
      }).length;
      rotations.push(...pages.map((page) => page.rotation));
      document = arrangeDocument(pages);
    } else {
      const pages: { width: number; height: number }[] = [];
      for (let number = 1; number <= pageCount; number++) {
        const { width, height } = (await pdf.getPage(number)).getViewport({ scale: 1 });
        pages.push({ width, height });
      }
      document = arrangePictures(pages);
    }

    // Pictures are cut out of the drawn page, so masks and colours are right.
    let drawn: {
      pageIndex: number;
      withoutText: boolean;
      canvas: HTMLCanvasElement;
      scale: number;
    } | null = null;

    const drawPage = async (pageIndex: number, withoutText: boolean) => {
      if (drawn?.pageIndex === pageIndex && drawn.withoutText === withoutText) {
        return drawn;
      }
      if (drawn) drawn.canvas.width = drawn.canvas.height = 0;

      const page = await pdf.getPage(pageIndex + 1);
      const rotation = (page.rotate + (rotations[pageIndex] ?? 0)) % 360;
      const size = page.getViewport({ scale: 1, rotation });
      const scale = Math.min(
        PICTURE_SCALE,
        Math.sqrt(MAX_PIXELS / (size.width * size.height))
      );
      const viewport = page.getViewport({ scale, rotation });
      const canvas = window.document.createElement("canvas");
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      const context = canvas.getContext("2d");
      if (!context) throw new Error(PICTURE_ERROR);
      if (withoutText) {
        // The text is added separately, so the background must not show it too.
        context.fillText = () => {};
        context.strokeText = () => {};
      }
      await page.render({ canvas, canvasContext: context, viewport }).promise;
      page.cleanup();

      drawn = { pageIndex, withoutText, canvas, scale };
      const start = mode === "editable" ? 0.6 : 0;
      onProgress(start + ((pageIndex + 1) / pageCount) * (0.95 - start));
      return drawn;
    };

    const encodePicture = async (picture: Picture): Promise<EncodedPicture> => {
      if (picture.color || picture.rotatedText) {
        const area = picture.rotatedText
          ? drawRotatedText(picture.rotatedText)
          : window.document.createElement("canvas");
        if (picture.color) area.width = area.height = 8;
        const context = area.getContext("2d");
        if (context && picture.color) {
          context.fillStyle = `#${picture.color}`;
          context.fillRect(0, 0, 8, 8);
        }
        const blob = await toBlob(area, "image/png");
        if (!blob) throw new Error(PICTURE_ERROR);
        return { data: new Uint8Array(await blob.arrayBuffer()), type: "png" };
      }

      const { canvas, scale } = await drawPage(
        picture.pageIndex,
        picture.withoutText ?? false
      );
      const x = Math.max(0, Math.floor(picture.x0 * scale));
      const y = Math.max(0, Math.floor(picture.y0 * scale));
      const crop = window.document.createElement("canvas");
      crop.width = Math.max(1, Math.min(canvas.width - x, Math.ceil((picture.x1 - picture.x0) * scale)));
      crop.height = Math.max(1, Math.min(canvas.height - y, Math.ceil((picture.y1 - picture.y0) * scale)));
      crop.getContext("2d")?.drawImage(canvas, -x, -y);

      const [png, jpeg] = await Promise.all([
        toBlob(crop, "image/png"),
        toBlob(crop, "image/jpeg", 0.88),
      ]);
      crop.width = crop.height = 0;
      if (!png || !jpeg) throw new Error(PICTURE_ERROR);

      // Drawings stay sharp as PNG; photos are much smaller as JPEG.
      const useJpeg = jpeg.size < png.size * 0.6;
      const chosen = useJpeg ? jpeg : png;
      return {
        data: new Uint8Array(await chosen.arrayBuffer()),
        type: useJpeg ? "jpeg" : "png",
      };
    };

    const blob = await writeDocx(document, encodePicture);
    return { blob, pageCount, picturePages, hiddenTextPages };
  } finally {
    await loadingTask.destroy();
  }
}
