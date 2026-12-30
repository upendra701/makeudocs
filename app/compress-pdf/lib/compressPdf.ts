import {
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFHexString,
  PDFName,
  PDFNumber,
  PDFObject,
  PDFRawStream,
  PDFRef,
  PDFStream,
  PDFString,
  decodePDFRawStream,
} from "pdf-lib";
import { findPlacedSizes } from "./imagePlacement";
import type { PlacedSize } from "./imagePlacement";

export type ImageSettings = {
  /** Sharpness kept for photos, in pixels per inch on the page. */
  photoDpi: number;
  /** Sharpness kept for pictures of text, which need more detail. */
  textDpi: number;
  /** JPEG quality from 0 to 1. */
  quality: number;
};

type ProgressHandler = (fraction: number) => void;

type DecodedImage = {
  canvas: HTMLCanvasElement;
  isJpeg: boolean;
};

type EncodedImage = {
  bytes: Uint8Array;
  colorSpace: PDFObject | null;
  filter: "DCTDecode" | "FlateDecode";
  bitsPerComponent: number;
};

/** Images smaller than this are left alone. */
const MIN_IMAGE_BYTES = 8 * 1024;
/** Avoids running out of memory on phones. */
const MAX_IMAGE_PIXELS = 60_000_000;
/** An image is only replaced when that saves at least this much. */
const REQUIRED_SAVING = 0.9;

const name = (value: string) => PDFName.of(value);

const nextFrame = () =>
  new Promise<void>((resolve) => setTimeout(resolve, 0));

function getNumber(dict: PDFDict, key: string, fallback = 0): number {
  const value = dict.lookup(name(key));
  return value instanceof PDFNumber ? value.asNumber() : fallback;
}

/** Number of colour channels, or 0 when the colour space is not supported. */
function countChannels(colorSpace: PDFObject | undefined): number {
  if (colorSpace === name("DeviceRGB")) return 3;
  if (colorSpace === name("DeviceGray")) return 1;

  if (
    colorSpace instanceof PDFArray &&
    colorSpace.lookup(0) === name("ICCBased")
  ) {
    const profile = colorSpace.lookup(1);
    const channels =
      profile instanceof PDFStream ? getNumber(profile.dict, "N") : 0;
    return channels === 1 || channels === 3 ? channels : 0;
  }

  return 0;
}

/** Undoes the per-row prediction that PNG-style data uses before Flate. */
function undoPredictor(
  data: Uint8Array,
  params: PDFObject | undefined,
  rowBytes: number,
  pixelBytes: number,
  height: number
): Uint8Array | null {
  const predictor =
    params instanceof PDFDict ? getNumber(params, "Predictor", 1) : 1;

  if (predictor === 1) return data;
  if (predictor < 10) return null;

  const output = new Uint8Array(rowBytes * height);

  for (let y = 0; y < height; y++) {
    const source = y * (rowBytes + 1);
    const target = y * rowBytes;
    const filter = data[source];

    for (let x = 0; x < rowBytes; x++) {
      const value = data[source + 1 + x];
      const left = x >= pixelBytes ? output[target + x - pixelBytes] : 0;
      const up = y > 0 ? output[target + x - rowBytes] : 0;
      let prediction = 0;

      if (filter === 1) prediction = left;
      else if (filter === 2) prediction = up;
      else if (filter === 3) prediction = (left + up) >> 1;
      else if (filter === 4) {
        const corner =
          y > 0 && x >= pixelBytes
            ? output[target + x - rowBytes - pixelBytes]
            : 0;
        const estimate = left + up - corner;
        const toLeft = Math.abs(estimate - left);
        const toUp = Math.abs(estimate - up);
        const toCorner = Math.abs(estimate - corner);
        prediction =
          toLeft <= toUp && toLeft <= toCorner
            ? left
            : toUp <= toCorner
              ? up
              : corner;
      }

      output[target + x] = value + prediction;
    }
  }

  return output;
}

/**
 * Removes metadata from a JPEG. Browsers rotate photos using their metadata,
 * but PDF readers do not, so it has to be ignored here as well.
 */
function stripJpegMetadata(bytes: Uint8Array): Uint8Array {
  const parts: Uint8Array[] = [bytes.subarray(0, 2)];
  let i = 2;

  while (i + 4 <= bytes.length && bytes[i] === 0xff) {
    const marker = bytes[i + 1];
    if (marker === 0xff) {
      i++;
      continue;
    }
    if (marker === 0xda) break;

    const end = i + 2 + ((bytes[i + 2] << 8) | bytes[i + 3]);
    if (marker !== 0xe1) parts.push(bytes.subarray(i, end));
    i = end;
  }

  parts.push(bytes.subarray(i));

  const output = new Uint8Array(
    parts.reduce((total, part) => total + part.length, 0)
  );
  let offset = 0;
  for (const part of parts) {
    output.set(part, offset);
    offset += part.length;
  }

  return output;
}

function createCanvas(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("Unable to prepare the images in this PDF.");
  return { canvas, context };
}

function releaseCanvas(canvas: HTMLCanvasElement) {
  canvas.width = 0;
  canvas.height = 0;
}

/** Reads uncompressed samples of a Flate image, one byte per channel. */
function readSamples(
  stream: PDFRawStream,
  channels: number,
  width: number,
  height: number
): Uint8Array | null {
  const params = stream.dict.lookup(name("DecodeParms"));
  const rowBytes = width * channels;
  const samples = undoPredictor(
    decodePDFRawStream(stream).decode(),
    params instanceof PDFArray ? params.lookup(0) : params,
    rowBytes,
    channels,
    height
  );

  return samples && samples.length >= rowBytes * height ? samples : null;
}

/** Turns a PDF image into a canvas, or returns null if it must be left as is. */
async function decodeImage(
  stream: PDFRawStream,
  width: number,
  height: number
): Promise<DecodedImage | null> {
  const { dict } = stream;
  const filterValue = dict.lookup(name("Filter"));
  const filter =
    filterValue instanceof PDFArray && filterValue.size() === 1
      ? filterValue.lookup(0)
      : filterValue;
  const colorSpace = dict.lookup(name("ColorSpace"));

  if (filter === name("DCTDecode")) {
    if (!countChannels(colorSpace)) return null;

    const bitmap = await createImageBitmap(
      new Blob([stripJpegMetadata(stream.contents) as BlobPart], {
        type: "image/jpeg",
      }),
      { colorSpaceConversion: "none" }
    );

    try {
      if (bitmap.width !== width || bitmap.height !== height) return null;
      const { canvas, context } = createCanvas(width, height);
      context.drawImage(bitmap, 0, 0);
      return { canvas, isJpeg: true };
    } finally {
      bitmap.close();
    }
  }

  if (
    filter !== name("FlateDecode") ||
    getNumber(dict, "BitsPerComponent") !== 8
  ) {
    return null;
  }

  let palette: Uint8Array | null = null;
  let channels = countChannels(colorSpace);

  if (
    colorSpace instanceof PDFArray &&
    colorSpace.lookup(0) === name("Indexed")
  ) {
    if (countChannels(colorSpace.lookup(1)) !== 3) return null;
    const table = colorSpace.lookup(3);
    if (table instanceof PDFRawStream) {
      palette = decodePDFRawStream(table).decode();
    } else if (table instanceof PDFString || table instanceof PDFHexString) {
      palette = table.asBytes();
    }
    if (!palette) return null;
    channels = 1;
  }

  if (!channels) return null;

  const samples = readSamples(stream, channels, width, height);
  if (!samples) return null;

  const { canvas, context } = createCanvas(width, height);
  const image = context.createImageData(width, height);
  const pixels = image.data;

  for (let i = 0, target = 0; i < width * height; i++, target += 4) {
    if (palette) {
      const entry = samples[i] * 3;
      pixels[target] = palette[entry];
      pixels[target + 1] = palette[entry + 1];
      pixels[target + 2] = palette[entry + 2];
    } else if (channels === 1) {
      pixels[target] = pixels[target + 1] = pixels[target + 2] = samples[i];
    } else {
      pixels[target] = samples[i * 3];
      pixels[target + 1] = samples[i * 3 + 1];
      pixels[target + 2] = samples[i * 3 + 2];
    }
    pixels[target + 3] = 255;
  }

  context.putImageData(image, 0, 0);
  return { canvas, isJpeg: false };
}

function resizeCanvas(
  source: HTMLCanvasElement,
  width: number,
  height: number
): HTMLCanvasElement {
  let current = source;

  // Halving in steps keeps small text smooth in every browser.
  while (current.width > width || current.height > height) {
    const { canvas, context } = createCanvas(
      Math.max(width, Math.ceil(current.width / 2)),
      Math.max(height, Math.ceil(current.height / 2))
    );
    context.imageSmoothingQuality = "high";
    context.drawImage(current, 0, 0, canvas.width, canvas.height);
    releaseCanvas(current);
    current = canvas;
  }

  return current;
}

/** True for pictures that are mostly one light background, such as a page. */
function looksLikeText(canvas: HTMLCanvasElement): boolean {
  const { canvas: sample, context } = createCanvas(
    Math.min(400, canvas.width),
    Math.min(400, canvas.height)
  );
  context.imageSmoothingEnabled = false;
  context.drawImage(canvas, 0, 0, sample.width, sample.height);
  const pixels = context.getImageData(0, 0, sample.width, sample.height).data;
  releaseCanvas(sample);

  const buckets = new Uint32Array(16);
  for (let i = 0; i < pixels.length; i += 4) {
    const darkest = Math.min(pixels[i], pixels[i + 1], pixels[i + 2]);
    buckets[darkest >> 4]++;
  }

  let common = 0;
  for (let i = 10; i < 16; i++) {
    common = Math.max(common, buckets[i] + (buckets[i + 1] ?? 0));
  }

  return common > (pixels.length / 4) * 0.6;
}

/** Stores a page-like picture with few colours, which keeps text crisp. */
function encodeWithPalette(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
  baseColorSpace: PDFObject,
  pdf: PDFDocument
): EncodedImage | null {
  const colors = new Map<number, number>();
  const indexes = new Uint8Array(width * height);

  for (let i = 0; i < indexes.length; i++) {
    // Sixteen levels per channel are enough for smooth letter edges.
    const color =
      (((pixels[i * 4] + 8) / 17) << 8) |
      (((pixels[i * 4 + 1] + 8) / 17) << 4) |
      ((pixels[i * 4 + 2] + 8) / 17);
    let index = colors.get(color);

    if (index === undefined) {
      if (colors.size === 256) return null;
      index = colors.size;
      colors.set(color, index);
    }

    indexes[i] = index;
  }

  const palette = new Uint8Array(colors.size * 3);
  let offset = 0;
  for (const color of colors.keys()) {
    palette[offset++] = ((color >> 8) & 15) * 17;
    palette[offset++] = ((color >> 4) & 15) * 17;
    palette[offset++] = (color & 15) * 17;
  }

  const bitsPerComponent = colors.size <= 16 ? 4 : 8;
  let data = indexes;

  if (bitsPerComponent === 4) {
    const rowBytes = Math.ceil(width / 2);
    data = new Uint8Array(rowBytes * height);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        data[y * rowBytes + (x >> 1)] |=
          indexes[y * width + x] << (x % 2 ? 0 : 4);
      }
    }
  }

  const hex = Array.from(palette, (value) =>
    value.toString(16).padStart(2, "0")
  ).join("");
  const colorSpace = pdf.context.obj([
    name("Indexed"),
    baseColorSpace,
    colors.size - 1,
    PDFHexString.of(hex),
  ]);

  return {
    bytes: pdf.context.flateStream(data).getContents(),
    colorSpace,
    filter: "FlateDecode",
    bitsPerComponent,
  };
}

async function encodeAsJpeg(
  canvas: HTMLCanvasElement,
  quality: number
): Promise<Uint8Array> {
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/jpeg", quality)
  );
  if (!blob) throw new Error("Unable to compress an image in this PDF.");
  return new Uint8Array(await blob.arrayBuffer());
}

/** Pixel size needed to show the image at the wanted sharpness. */
function getTargetSize(
  width: number,
  height: number,
  placed: PlacedSize,
  dpi: number
) {
  const scale = Math.min(
    1,
    Math.max(
      ((placed.width / 72) * dpi) / width,
      ((placed.height / 72) * dpi) / height
    )
  );

  // A small reduction would soften the image without saving much.
  if (scale > 0.85) return { width, height };

  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

function replaceImage(
  pdf: PDFDocument,
  ref: PDFRef,
  original: PDFRawStream,
  width: number,
  height: number,
  encoded: EncodedImage
) {
  const dict = original.dict.clone(pdf.context);

  for (const key of ["DecodeParms", "Alternates", "Metadata"]) {
    dict.delete(name(key));
  }

  dict.set(name("Width"), PDFNumber.of(width));
  dict.set(name("Height"), PDFNumber.of(height));
  dict.set(name("Filter"), name(encoded.filter));
  dict.set(name("BitsPerComponent"), PDFNumber.of(encoded.bitsPerComponent));
  dict.set(name("Length"), PDFNumber.of(encoded.bytes.length));
  if (encoded.colorSpace) dict.set(name("ColorSpace"), encoded.colorSpace);

  pdf.context.assign(ref, PDFRawStream.of(dict, encoded.bytes));
}

/** Compresses one image in place. Unsupported images are left untouched. */
async function compressImage(
  pdf: PDFDocument,
  ref: PDFRef,
  stream: PDFRawStream,
  placed: PlacedSize,
  settings: ImageSettings,
  isTransparencyMask: boolean
) {
  const { dict } = stream;
  const width = getNumber(dict, "Width");
  const height = getNumber(dict, "Height");

  if (
    stream.contents.length < MIN_IMAGE_BYTES ||
    width < 1 ||
    height < 1 ||
    width * height > MAX_IMAGE_PIXELS ||
    dict.has(name("Decode")) ||
    dict.has(name("Matte")) ||
    dict.lookup(name("Mask")) instanceof PDFArray ||
    dict.lookup(name("ImageMask"))?.toString() === "true"
  ) {
    return;
  }

  // The colours of these images are tied to the exact size of their mask.
  const mask = dict.lookup(name("SMask"));
  if (mask instanceof PDFStream && mask.dict.has(name("Matte"))) return;

  const decoded = await decodeImage(stream, width, height);
  if (!decoded) return;

  let canvas = decoded.canvas;

  try {
    const isText = !isTransparencyMask && looksLikeText(canvas);
    const target = getTargetSize(
      width,
      height,
      placed,
      isText ? settings.textDpi : settings.photoDpi
    );
    canvas = resizeCanvas(canvas, target.width, target.height);

    const candidates: EncodedImage[] = [];
    const readPixels = () =>
      canvas
        .getContext("2d")!
        .getImageData(0, 0, target.width, target.height).data;

    if (isTransparencyMask) {
      const pixels = readPixels();
      const samples = new Uint8Array(target.width * target.height);
      for (let i = 0; i < samples.length; i++) samples[i] = pixels[i * 4];
      candidates.push({
        bytes: pdf.context.flateStream(samples).getContents(),
        colorSpace: name("DeviceGray"),
        filter: "FlateDecode",
        bitsPerComponent: 8,
      });
    } else {
      const colorSpace = dict.lookup(name("ColorSpace"));
      const isRgb = countChannels(colorSpace) === 3;

      candidates.push({
        bytes: await encodeAsJpeg(canvas, settings.quality),
        // The browser always writes JPEGs with three colour channels.
        colorSpace: isRgb ? null : name("DeviceRGB"),
        filter: "DCTDecode",
        bitsPerComponent: 8,
      });

      if (isText && !decoded.isJpeg) {
        const crisp = encodeWithPalette(
          readPixels(),
          target.width,
          target.height,
          (isRgb && dict.get(name("ColorSpace"))) || name("DeviceRGB"),
          pdf
        );
        if (crisp) candidates.push(crisp);
      }
    }

    const best = candidates.reduce((a, b) =>
      b.bytes.length < a.bytes.length ? b : a
    );

    if (best.bytes.length < stream.contents.length * REQUIRED_SAVING) {
      replaceImage(pdf, ref, stream, target.width, target.height, best);
    }
  } finally {
    releaseCanvas(canvas);
  }
}

/** Deletes objects that nothing in the document points to any more. */
function removeUnusedObjects(pdf: PDFDocument) {
  const { context } = pdf;
  const used = new Set<PDFRef>();
  const { Root, Info, ID } = context.trailerInfo;
  const pending: (PDFObject | undefined)[] = [Root, Info, ID];

  while (pending.length) {
    const object = pending.pop();

    if (object instanceof PDFRef) {
      if (used.has(object)) continue;
      used.add(object);
      pending.push(context.lookup(object));
    } else if (object instanceof PDFDict) {
      for (const value of object.values()) pending.push(value);
    } else if (object instanceof PDFArray) {
      for (const value of object.asArray()) pending.push(value);
    } else if (object instanceof PDFStream) {
      pending.push(object.dict);
    }
  }

  for (const [ref] of context.enumerateIndirectObjects()) {
    if (!used.has(ref)) context.delete(ref);
  }
}

/** Compresses data that was stored without any compression. */
function compressPlainStreams(pdf: PDFDocument) {
  for (const [ref, object] of pdf.context.enumerateIndirectObjects()) {
    if (
      !(object instanceof PDFRawStream) ||
      object.contents.length < 256 ||
      object.dict.has(name("Filter")) ||
      // Metadata stays readable for other programs.
      object.dict.lookup(name("Type")) === name("Metadata")
    ) {
      continue;
    }

    const bytes = pdf.context.flateStream(object.contents).getContents();
    if (bytes.length >= object.contents.length) continue;

    const dict = object.dict.clone(pdf.context);
    dict.delete(name("DecodeParms"));
    dict.set(name("Filter"), name("FlateDecode"));
    dict.set(name("Length"), PDFNumber.of(bytes.length));
    pdf.context.assign(ref, PDFRawStream.of(dict, bytes));
  }
}

/**
 * Makes a PDF smaller without redrawing its pages: images are resized and
 * recompressed, while text, links, forms and bookmarks stay as they are.
 */
export async function compressPdfImages(
  data: Uint8Array,
  settings: ImageSettings,
  onProgress: ProgressHandler
): Promise<{ bytes: Uint8Array; pageCount: number }> {
  const pdf = await PDFDocument.load(data, { updateMetadata: false });
  const { context } = pdf;
  const pages = pdf.getPages();

  removeUnusedObjects(pdf);

  let placedSizes = new Map<PDFRef, PlacedSize>();
  try {
    placedSizes = findPlacedSizes(pdf);
  } catch (error) {
    console.warn("Image sizes could not be measured:", error);
  }

  // Without a measured size, assume the image could fill the largest page.
  const largestPage = pages.reduce(
    (size, page) => Math.max(size, page.getWidth(), page.getHeight()),
    1
  );
  const fallbackSize = { width: largestPage, height: largestPage };

  const images: [PDFRef, PDFRawStream][] = [];
  const maskSizes = new Map<PDFRef, PlacedSize>();

  for (const [ref, object] of context.enumerateIndirectObjects()) {
    if (
      !(object instanceof PDFRawStream) ||
      object.dict.lookup(name("Subtype")) !== name("Image")
    ) {
      continue;
    }

    images.push([ref, object]);

    const mask = object.dict.get(name("SMask"));
    if (mask instanceof PDFRef) {
      const size = placedSizes.get(ref) ?? fallbackSize;
      const previous = maskSizes.get(mask);
      maskSizes.set(mask, {
        width: Math.max(size.width, previous?.width ?? 0),
        height: Math.max(size.height, previous?.height ?? 0),
      });
    }
  }

  for (let index = 0; index < images.length; index++) {
    const [ref, stream] = images[index];

    try {
      await compressImage(
        pdf,
        ref,
        stream,
        maskSizes.get(ref) ?? placedSizes.get(ref) ?? fallbackSize,
        settings,
        maskSizes.has(ref)
      );
    } catch (error) {
      // One unusual image should not stop the rest from being compressed.
      console.warn("An image was left unchanged:", error);
    }

    onProgress((index + 1) / images.length);
    await nextFrame();
  }

  compressPlainStreams(pdf);

  const bytes = await pdf.save({
    useObjectStreams: true,
    addDefaultPage: false,
    updateFieldAppearances: false,
  });

  return { bytes, pageCount: pages.length };
}
