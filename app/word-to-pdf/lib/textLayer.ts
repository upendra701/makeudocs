import {
  beginText,
  endText,
  PDFDocument,
  PDFHexString,
  PDFPage,
  PDFString,
  setCharacterSqueeze,
  setFontAndSize,
  setTextMatrix,
  setTextRenderingMode,
  showText,
  TextRenderingMode,
} from "pdf-lib";

/**
 * The PDF pages are pictures of the rendered document, so they look identical
 * for every font and script. This module adds an invisible layer of real text
 * over each picture, which makes the PDF selectable, searchable and copyable.
 */

/** A piece of text and its position, in CSS pixels from the page's top left. */
export type TextBox = {
  text: string;
  left: number;
  top: number;
  width: number;
  height: number;
};

// A minimal TrueType font whose only glyph is empty (1000 units per em, 500 wide).
const EMPTY_FONT_BASE64 =
  "AAEAAAAHAEAAAgAwY21hcAAMACYAAAB8AAAAJGdseWYAAAAAAAAAoAAAAARoZWFkYQhDPQAAAKQAAAA2aGhlYQUWAS4AAADcAAAAJGhtdHgB9AAAAAABAAAAAARsb2NhAAAAAAAAAQQAAAAEbWF4cAACAAEAAAEIAAAAIAAAAAEAAwABAAAADAAEABgAAAACAAIAAAAA//8AAP//AAEAAAAAAAAAAQAAAAEAAAOALfBfDzz1AAAD6AAAAAAAAAAAAAAAAAAAAAAAAP84AfQDIAAAAAgAAgAAAAAAAAABAAADIP84AAAB9AAAAAAB9AABAAAAAAAAAAAAAAAAAAAAAQH0AAAAAAAAAAEAAAABAAAAAAAAAAAAAQAAAAAAAAAAAAAAAAAAAAA=";

const GLYPH_WIDTH = 500;
const DESCENT = 0.2;

// Hebrew, Arabic and related scripts, which are written right to left.
const RIGHT_TO_LEFT = /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufefc]/;

const splitCharacters = (text: string): string[] => {
  // Keep combined characters together, such as Telugu and Hindi syllables.
  if (typeof Intl !== "undefined" && "Segmenter" in Intl) {
    const segmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" });
    return Array.from(segmenter.segment(text), ({ segment }) => segment);
  }
  return Array.from(text);
};

/** Reads every visible word under `root`, with its position on the page. */
export function collectTextBoxes(root: HTMLElement): TextBox[] {
  const doc = root.ownerDocument;
  const origin = root.getBoundingClientRect();
  const boxes: TextBox[] = [];
  const range = doc.createRange();

  const visibleRects = (node: Text, start: number, end: number) => {
    range.setStart(node, start);
    range.setEnd(node, end);
    return Array.from(range.getClientRects()).filter(
      (rect) => rect.width > 0 && rect.height > 0
    );
  };

  const addBox = (text: string, rect: DOMRect) => {
    boxes.push({
      text,
      left: rect.left - origin.left,
      top: rect.top - origin.top,
      width: rect.width,
      height: rect.height,
    });
  };

  const walker = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT);

  for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
    const parent = node.parentElement;
    if (!parent || /^(STYLE|SCRIPT)$/.test(parent.tagName)) continue;
    if (doc.defaultView?.getComputedStyle(parent).visibility === "hidden") continue;

    for (const match of node.data.matchAll(/^\s+|(\S+)(\s*)/g)) {
      const start = match.index;
      const word = match[1];

      if (!word) {
        const [rect] = visibleRects(node, start, start + match[0].length);
        if (rect) addBox(" ", rect);
        continue;
      }

      const space = match[2] ? " " : "";
      const rects = visibleRects(node, start, start + word.length);

      if (rects.length === 1) {
        addBox(word + space, rects[0]);
        continue;
      }

      // The word wraps onto another line, so place each character by itself.
      let offset = start;
      const characters = splitCharacters(word);
      characters.forEach((character, index) => {
        const [rect] = visibleRects(node, offset, offset + character.length);
        offset += character.length;
        if (rect) addBox(index === characters.length - 1 ? character + space : character, rect);
      });
    }
  }

  return boxes;
}

const toUtf16Hex = (text: string) =>
  Array.from({ length: text.length }, (_, index) =>
    text.charCodeAt(index).toString(16).padStart(4, "0")
  ).join("");

const toCodeHex = (code: number) => code.toString(16).padStart(4, "0");

/** Draws invisible text on the pages of one PDF. Call `finish` before saving. */
export function createTextLayer(pdf: PDFDocument) {
  const { context } = pdf;
  const fontRef = context.nextRef();
  const codes = new Map<string, number>();

  const encode = (characters: string[]) =>
    characters
      .map((character) => {
        let code = codes.get(character);
        if (code === undefined) {
          code = codes.size + 1;
          // Codes are two bytes. No real document uses this many characters.
          if (code > 0xffff) return "";
          codes.set(character, code);
        }
        return toCodeHex(code);
      })
      .join("");

  /** `scale` converts CSS pixels to PDF points; `offsetY` is the top of this page in the source. */
  const draw = (page: PDFPage, boxes: TextBox[], scale: number, offsetY: number) => {
    if (boxes.length === 0) return;

    const fontKey = page.node.newFontDictionary("TextLayer", fontRef);
    const pageHeight = page.getHeight();

    page.pushOperators(beginText(), setTextRenderingMode(TextRenderingMode.Invisible));

    for (const box of boxes) {
      const characters = splitCharacters(box.text);
      const visibleCount = Math.max(1, characters.filter((character) => character !== " ").length);
      const size = box.height * scale;
      const naturalWidth = (visibleCount * size * GLYPH_WIDTH) / 1000;
      const squeeze = (box.width * scale) / naturalWidth;
      let left = box.left * scale;

      if (RIGHT_TO_LEFT.test(box.text)) {
        // PDF text is stored in visual order, so the last character comes first.
        characters.reverse();
        if (characters[0] === " ") left -= (squeeze * size * GLYPH_WIDTH) / 1000;
      }

      const baseline = pageHeight - (box.top + box.height - offsetY) * scale + size * DESCENT;

      page.pushOperators(
        setFontAndSize(fontKey, size),
        setCharacterSqueeze(squeeze * 100),
        setTextMatrix(1, 0, 0, 1, left, baseline),
        showText(PDFHexString.of(encode(characters)))
      );
    }

    page.pushOperators(endText());
  };

  const finish = () => {
    if (codes.size === 0) return;

    const entries = Array.from(codes, ([text, code]) => `<${toCodeHex(code)}> <${toUtf16Hex(text)}>`);
    const blocks: string[] = [];
    for (let index = 0; index < entries.length; index += 100) {
      const block = entries.slice(index, index + 100);
      blocks.push(`${block.length} beginbfchar\n${block.join("\n")}\nendbfchar`);
    }

    const toUnicode = [
      "/CIDInit /ProcSet findresource begin",
      "12 dict begin",
      "begincmap",
      "/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def",
      "/CMapName /Adobe-Identity-UCS def",
      "/CMapType 2 def",
      "1 begincodespacerange",
      "<0000> <ffff>",
      "endcodespacerange",
      ...blocks,
      "endcmap",
      "CMapName currentdict /CMap defineresource pop",
      "end",
      "end",
    ].join("\n");

    const fontBytes = Uint8Array.from(atob(EMPTY_FONT_BASE64), (character) => character.charCodeAt(0));
    const fontFile = context.register(context.flateStream(fontBytes, { Length1: fontBytes.length }));
    const descriptor = context.register(
      context.obj({
        Type: "FontDescriptor",
        FontName: "EmptyFont",
        Flags: 4,
        FontBBox: [0, -200, GLYPH_WIDTH, 800],
        ItalicAngle: 0,
        Ascent: 800,
        Descent: -200,
        CapHeight: 800,
        StemV: 80,
        FontFile2: fontFile,
      })
    );
    const descendant = context.register(
      context.obj({
        Type: "Font",
        Subtype: "CIDFontType2",
        BaseFont: "EmptyFont",
        CIDSystemInfo: { Registry: PDFString.of("Adobe"), Ordering: PDFString.of("Identity"), Supplement: 0 },
        FontDescriptor: descriptor,
        DW: GLYPH_WIDTH,
        // Every code uses the single empty glyph.
        CIDToGIDMap: context.register(context.flateStream(new Uint8Array((codes.size + 1) * 2))),
      })
    );

    context.assign(
      fontRef,
      context.obj({
        Type: "Font",
        Subtype: "Type0",
        BaseFont: "EmptyFont",
        Encoding: "Identity-H",
        DescendantFonts: [descendant],
        ToUnicode: context.register(context.flateStream(toUnicode)),
      })
    );
  };

  return { draw, finish };
}
