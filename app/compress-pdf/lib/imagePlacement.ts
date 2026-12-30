import {
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFName,
  PDFNumber,
  PDFRawStream,
  PDFRef,
  PDFStream,
  decodePDFRawStream,
} from "pdf-lib";

type Matrix = [number, number, number, number, number, number];

/** Largest size, in points, at which an image is shown anywhere in the PDF. */
export type PlacedSize = { width: number; height: number };

type DrawCommand = { name: string; matrix: Matrix };

const IDENTITY: Matrix = [1, 0, 0, 1, 0, 0];
const MAX_FORM_DEPTH = 8;
const MAX_FORM_VISITS = 5000;

const WHITESPACE = new Set([0, 9, 10, 12, 13, 32]);
const DELIMITERS = new Set([..."()<>[]{}/%"].map((c) => c.charCodeAt(0)));

const multiply = (m: Matrix, n: Matrix): Matrix => [
  m[0] * n[0] + m[1] * n[2],
  m[0] * n[1] + m[1] * n[3],
  m[2] * n[0] + m[3] * n[2],
  m[2] * n[1] + m[3] * n[3],
  m[4] * n[0] + m[5] * n[2] + n[4],
  m[4] * n[1] + m[5] * n[3] + n[5],
];

/** Finds every "/Name Do" in a content stream with the matrix it is drawn at. */
export function findDrawCommands(bytes: Uint8Array): DrawCommand[] {
  const commands: DrawCommand[] = [];
  const saved: Matrix[] = [];
  let matrix = IDENTITY;
  let numbers: number[] = [];
  let lastName = "";
  let i = 0;

  const isRegular = (byte: number) =>
    !WHITESPACE.has(byte) && !DELIMITERS.has(byte);

  const readWord = () => {
    const start = i;
    while (i < bytes.length && isRegular(bytes[i])) i++;
    let word = "";
    for (let k = start; k < i; k++) word += String.fromCharCode(bytes[k]);
    return word;
  };

  while (i < bytes.length) {
    const byte = bytes[i];

    if (WHITESPACE.has(byte)) {
      i++;
    } else if (byte === 0x25) {
      // Comment
      while (i < bytes.length && bytes[i] !== 10 && bytes[i] !== 13) i++;
    } else if (byte === 0x28) {
      // Text in brackets, which may contain nested or escaped brackets
      let depth = 0;
      do {
        if (bytes[i] === 0x5c) i++;
        else if (bytes[i] === 0x28) depth++;
        else if (bytes[i] === 0x29) depth--;
        i++;
      } while (depth > 0 && i < bytes.length);
    } else if (byte === 0x3c && bytes[i + 1] !== 0x3c) {
      // Text written as hexadecimal
      while (i < bytes.length && bytes[i] !== 0x3e) i++;
      i++;
    } else if (byte === 0x2f) {
      i++;
      lastName = readWord();
    } else if (DELIMITERS.has(byte)) {
      i++;
    } else {
      const word = readWord();
      const value = Number(word);

      if (word !== "" && !Number.isNaN(value)) {
        numbers.push(value);
        continue;
      }

      if (word === "q") {
        saved.push(matrix);
      } else if (word === "Q") {
        matrix = saved.pop() ?? matrix;
      } else if (word === "cm" && numbers.length >= 6) {
        matrix = multiply(numbers.slice(-6) as Matrix, matrix);
      } else if (word === "Do") {
        commands.push({ name: lastName, matrix });
      } else if (word === "ID") {
        // Skip the data of an image written directly into the page
        i++;
        while (
          i < bytes.length &&
          !(
            WHITESPACE.has(bytes[i]) &&
            bytes[i + 1] === 0x45 &&
            bytes[i + 2] === 0x49 &&
            (i + 3 >= bytes.length || !isRegular(bytes[i + 3]))
          )
        ) {
          i++;
        }
        i += 3;
      }

      numbers = [];
    }
  }

  return commands;
}

function readStream(stream: PDFStream): Uint8Array {
  return stream instanceof PDFRawStream
    ? decodePDFRawStream(stream).decode()
    : stream.getContents();
}

function readPageContents(contents: PDFStream | PDFArray): Uint8Array {
  if (contents instanceof PDFStream) return readStream(contents);

  const parts = contents
    .asArray()
    .map((_, index) => readStream(contents.lookup(index, PDFStream)));
  const joined = new Uint8Array(
    parts.reduce((total, part) => total + part.length + 1, 0)
  );
  let offset = 0;

  for (const part of parts) {
    joined.set(part, offset);
    offset += part.length;
    joined[offset++] = 10;
  }

  return joined;
}

/**
 * Works out how large each image appears on the pages. Images that cannot be
 * found this way, such as those in annotations, are missing from the result.
 */
export function findPlacedSizes(pdf: PDFDocument): Map<PDFRef, PlacedSize> {
  const sizes = new Map<PDFRef, PlacedSize>();
  const parsedForms = new Map<PDFRef, DrawCommand[]>();
  let formVisits = 0;

  const visit = (
    commands: DrawCommand[],
    resources: PDFDict | undefined,
    base: Matrix,
    depth: number
  ) => {
    const xObjects = resources?.lookupMaybe(PDFName.of("XObject"), PDFDict);
    if (!xObjects) return;

    for (const command of commands) {
      const ref = xObjects.get(PDFName.of(command.name));
      if (!(ref instanceof PDFRef)) continue;

      const object = pdf.context.lookup(ref);
      if (!(object instanceof PDFStream)) continue;

      const subtype = object.dict.lookup(PDFName.of("Subtype"));
      const matrix = multiply(command.matrix, base);

      if (subtype === PDFName.of("Image")) {
        const previous = sizes.get(ref);
        sizes.set(ref, {
          width: Math.max(
            previous?.width ?? 0,
            Math.hypot(matrix[0], matrix[1])
          ),
          height: Math.max(
            previous?.height ?? 0,
            Math.hypot(matrix[2], matrix[3])
          ),
        });
      } else if (subtype === PDFName.of("Form") && depth < MAX_FORM_DEPTH) {
        if (++formVisits > MAX_FORM_VISITS) {
          throw new Error("Too many nested drawings to measure.");
        }

        let formCommands = parsedForms.get(ref);
        if (!formCommands) {
          formCommands = findDrawCommands(readStream(object));
          parsedForms.set(ref, formCommands);
        }

        const formMatrix = object.dict
          .lookupMaybe(PDFName.of("Matrix"), PDFArray)
          ?.asArray()
          .map((value) => (value instanceof PDFNumber ? value.asNumber() : 0));

        visit(
          formCommands,
          object.dict.lookupMaybe(PDFName.of("Resources"), PDFDict) ??
            resources,
          formMatrix?.length === 6
            ? multiply(formMatrix as Matrix, matrix)
            : matrix,
          depth + 1
        );
      }
    }
  };

  for (const page of pdf.getPages()) {
    const contents = page.node.Contents();
    if (!contents) continue;

    visit(
      findDrawCommands(readPageContents(contents)),
      page.node.Resources(),
      IDENTITY,
      0
    );
  }

  return sizes;
}
