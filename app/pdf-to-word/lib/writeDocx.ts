import { PAGE_NUMBER } from "./arrange";
import type {
  Block,
  ParagraphBlock,
  Picture,
  Run,
  Section,
  TableBlock,
  WordDocument,
} from "./arrange";
import { createZip } from "./zip";

export type EncodedPicture = { data: Uint8Array; type: "png" | "jpeg" };

const NAMESPACES =
  'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" ' +
  'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" ' +
  'xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" ' +
  'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" ' +
  'xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"';
const RELATIONSHIPS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';

/** Height of a normal line compared with the text size, for common fonts. */
const LINE_HEIGHTS: Record<string, number> = {
  Calibri: 1.22,
  "Calibri Light": 1.22,
  Cambria: 1.17,
  Arial: 1.15,
  "Times New Roman": 1.15,
  "Courier New": 1.13,
  Verdana: 1.215,
  Georgia: 1.136,
  "Segoe UI": 1.33,
};

const BULLET_CHARS: Record<string, string> = {
  "\uF0B7": "•",
  "·": "•",
  "●": "•",
  "‣": "•",
  "\u2043": "•",
  "*": "•",
  "\uF0A7": "▪",
  "§": "▪",
  "■": "▪",
  o: "◦",
  "○": "◦",
  "\uF0A8": "□",
  "\uF0D8": "➢",
  "Ø": "➢",
  "\uF076": "❖",
  "\uF0FC": "✓",
  "✔": "✓",
};

const twips = (points: number) => Math.round(points * 20);
const emu = (points: number) => Math.max(1, Math.round(points * 12700));

const escapeXml = (text: string) =>
  text
    // Characters that are not allowed in XML would make the file unreadable.
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, "")
    .replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

/** Builds a DOCX file from the arranged document. */
export async function writeDocx(
  document: WordDocument,
  encodePicture: (picture: Picture) => Promise<EncodedPicture>
): Promise<Blob> {
  const files: { name: string; data: Uint8Array }[] = [];
  const relationships: string[] = [];
  const links = new Map<string, string>();
  const numberings: string[] = [];
  const bulletIds = new Map<string, number>();
  const numberLists = new Map<string, { id: number; value: number }>();
  let pictureCount = 0;

  const add = (name: string, text: string) =>
    files.push({ name, data: new TextEncoder().encode(text) });

  const addRelationship = (type: string, target: string, external = false) => {
    const id = `rId${relationships.length + 1}`;
    relationships.push(
      `<Relationship Id="${id}" Type="${RELATIONSHIPS}/${type}" Target="${escapeXml(target)}"${external ? ' TargetMode="External"' : ""}/>`
    );
    return id;
  };

  const writePicture = async (
    picture: Picture,
    placement: "inline" | "front" | "behind",
    wrap?: number
  ) => {
    const { data, type } = await encodePicture(picture);
    const number = ++pictureCount;
    const name = `image${number}.${type === "png" ? "png" : "jpg"}`;
    files.push({ name: `word/media/${name}`, data });
    const id = addRelationship("image", `media/${name}`);
    const width = emu(picture.x1 - picture.x0);
    const height = emu(picture.y1 - picture.y0);
    const extent = `<wp:extent cx="${width}" cy="${height}"/>`;
    const details =
      `<wp:docPr id="${number}" name="Picture ${number}"${picture.rotatedText ? ` descr="${escapeXml(picture.rotatedText.text)}"` : ""}/><wp:cNvGraphicFramePr/>` +
      `<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic>` +
      `<pic:nvPicPr><pic:cNvPr id="${number}" name="${name}"/><pic:cNvPicPr/></pic:nvPicPr>` +
      `<pic:blipFill><a:blip r:embed="${id}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>` +
      `<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${width}" cy="${height}"/></a:xfrm>` +
      `<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic>`;

    if (placement === "inline") {
      return `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0">${extent}${details}</wp:inline></w:drawing></w:r>`;
    }
    return (
      `<w:r><w:drawing><wp:anchor distT="0" distB="0" distL="${emu(wrap ?? 0)}" distR="${emu(wrap ?? 0)}" simplePos="0" relativeHeight="${number}" ` +
      `behindDoc="${placement === "behind" ? 1 : 0}" locked="0" layoutInCell="1" allowOverlap="1"><wp:simplePos x="0" y="0"/>` +
      `<wp:positionH relativeFrom="page"><wp:posOffset>${Math.round(picture.x0 * 12700)}</wp:posOffset></wp:positionH>` +
      `<wp:positionV relativeFrom="page"><wp:posOffset>${Math.round(picture.y0 * 12700)}</wp:posOffset></wp:positionV>` +
      `${extent}<wp:effectExtent l="0" t="0" r="0" b="0"/>${wrap === undefined ? "<wp:wrapNone/>" : '<wp:wrapSquare wrapText="bothSides"/>'}${details}</wp:anchor></w:drawing></w:r>`
    );
  };

  const writeRunStyle = (run: Omit<Run, "text">) => {
    const font = escapeXml(run.font);
    return (
      `<w:rPr><w:rFonts w:ascii="${font}" w:hAnsi="${font}" w:eastAsia="${font}" w:cs="${font}"/>` +
      (run.bold ? "<w:b/><w:bCs/>" : '<w:b w:val="0"/><w:bCs w:val="0"/>') +
      (run.italic ? "<w:i/><w:iCs/>" : '<w:i w:val="0"/><w:iCs w:val="0"/>') +
      `<w:color w:val="${run.color === "000000" ? "auto" : run.color}"/>` +
      `<w:sz w:val="${Math.round(run.size * 2)}"/><w:szCs w:val="${Math.round(run.size * 2)}"/>` +
      (run.underline ? '<w:u w:val="single"/>' : "") +
      (run.shade ? `<w:shd w:val="clear" w:color="auto" w:fill="${run.shade}"/>` : "") +
      (run.position === "normal" ? "" : `<w:vertAlign w:val="${run.position}"/>`) +
      (run.rtl ? "<w:rtl/>" : "") +
      "</w:rPr>"
    );
  };

  const writeRun = (run: Run) => {
    const style = writeRunStyle(run);
    const content = run.text
      .split(new RegExp(`(\\t|${PAGE_NUMBER})`))
      .filter(Boolean)
      .map((part) => {
        if (part === "\t") return `<w:r>${style}<w:tab/></w:r>`;
        if (part === PAGE_NUMBER) {
          return `<w:fldSimple w:instr=" PAGE "><w:r>${style}<w:t>1</w:t></w:r></w:fldSimple>`;
        }
        return `<w:r>${style}<w:t xml:space="preserve">${escapeXml(part)}</w:t></w:r>`;
      })
      .join("");

    if (!run.link) return content;
    let id = links.get(run.link);
    if (!id) {
      id = addRelationship("hyperlink", run.link, true);
      links.set(run.link, id);
    }
    return `<w:hyperlink r:id="${id}">${content}</w:hyperlink>`;
  };

  const addNumbering = (format: string, text: string, start: number) => {
    // Word draws its usual round bullet with the Symbol font.
    const isDot = format === "bullet" && text === "•";
    const font = isDot ? "Symbol" : "Segoe UI Symbol";
    const id = numberings.length + 1;
    numberings.push(
      `<w:abstractNum w:abstractNumId="${id}"><w:multiLevelType w:val="singleLevel"/><w:lvl w:ilvl="0">` +
        `<w:start w:val="${start}"/><w:numFmt w:val="${format}"/><w:lvlText w:val="${isDot ? "\uF0B7" : escapeXml(text)}"/><w:lvlJc w:val="left"/>` +
        (format === "bullet"
          ? `<w:rPr><w:rFonts w:ascii="${font}" w:hAnsi="${font}" w:hint="default"/><w:b w:val="0"/><w:i w:val="0"/></w:rPr>`
          : "") +
        "</w:lvl></w:abstractNum>"
    );
    return id;
  };

  const getListId = (paragraph: ParagraphBlock) => {
    const { list } = paragraph;
    if (!list) return 0;

    if (list.type === "bullet") {
      const char = BULLET_CHARS[list.char] ?? list.char;
      const id = bulletIds.get(char) ?? addNumbering("bullet", char, 1);
      bulletIds.set(char, id);
      return id;
    }

    // Continue a list only when the numbers follow each other.
    const key = `${list.end}|${Math.round((paragraph.left + paragraph.firstLine) / 6)}`;
    const current = numberLists.get(key);
    if (current && current.value + 1 === list.value) {
      current.value = list.value;
      return current.id;
    }
    const id = addNumbering("decimal", `%1${list.end}`, list.value);
    numberLists.set(key, { id, value: list.value });
    return id;
  };

  const writeSection = (section: Section, isFirst: boolean, references: string) => {
    const { margins, columns } = section;
    const columnXml = columns.length
      ? `<w:cols w:num="${columns.length}" w:equalWidth="0">${columns
          .map(
            ({ width, space }) =>
              `<w:col w:w="${twips(width)}" w:space="${twips(space)}"/>`
          )
          .join("")}</w:cols>`
      : "";
    return (
      `<w:sectPr>${isFirst ? references : ""}` +
      `<w:type w:val="${section.startsPage ? "nextPage" : "continuous"}"/>` +
      `<w:pgSz w:w="${twips(section.width)}" w:h="${twips(section.height)}"${section.width > section.height ? ' w:orient="landscape"' : ""}/>` +
      `<w:pgMar w:top="${twips(margins.top)}" w:right="${twips(margins.right)}" w:bottom="${twips(margins.bottom)}" w:left="${twips(margins.left)}" ` +
      `w:header="${twips(document.headerTop)}" w:footer="${twips(document.footerBottom)}" w:gutter="0"/>` +
      (isFirst && document.firstPageNumber !== 1
        ? `<w:pgNumType w:start="${Math.max(0, document.firstPageNumber)}"/>`
        : "") +
      columnXml +
      (isFirst && document.plainFirstPage ? "<w:titlePg/>" : "") +
      "</w:sectPr>"
    );
  };

  const writeParagraph = async (
    paragraph: ParagraphBlock,
    after = 0,
    sectionXml = ""
  ) => {
    const listId = getListId(paragraph);
    const font = paragraph.runs[0]?.font ?? document.font;
    const natural = (LINE_HEIGHTS[font] ?? 1.2) * paragraph.size;
    const lineRatio = Math.min(4, Math.max(0.7, paragraph.lineHeight / natural));
    // Small differences come from rounding, so use ordinary single spacing.
    const line = Math.round((Math.abs(lineRatio - 1) < 0.04 ? 1 : lineRatio) * 240);
    const spacing = paragraph.picture
      ? 'w:line="240" w:lineRule="auto"'
      : paragraph.size <= 2
        ? `w:line="${Math.max(20, twips(paragraph.lineHeight))}" w:lineRule="exact"`
        : `w:line="${line}" w:lineRule="auto"`;
    const hasText = paragraph.runs.length > 0;
    const markStyle = hasText
      ? writeRunStyle({ ...paragraph.runs[0], underline: false, shade: null, position: "normal" })
      : `<w:rPr><w:sz w:val="${Math.max(2, Math.round(paragraph.size * 2))}"/></w:rPr>`;

    const properties =
      "<w:pPr>" +
      (paragraph.heading ? `<w:pStyle w:val="Heading${paragraph.heading}"/>` : "") +
      (paragraph.breakBefore === "page" ? "<w:pageBreakBefore/>" : "") +
      (listId
        ? `<w:numPr><w:ilvl w:val="0"/><w:numId w:val="${listId}"/></w:numPr>`
        : "") +
      (paragraph.borderBottom
        ? `<w:pBdr><w:bottom w:val="single" w:sz="4" w:space="1" w:color="${paragraph.borderBottom}"/></w:pBdr>`
        : "") +
      (paragraph.tabs.length
        ? `<w:tabs>${paragraph.tabs
            .map(
              (tab) =>
                `<w:tab w:val="${tab.align}"${tab.dots ? ' w:leader="dot"' : ""} w:pos="${twips(tab.position)}"/>`
            )
            .join("")}</w:tabs>`
        : "") +
      (paragraph.rtl ? "<w:bidi/>" : "") +
      `<w:spacing w:before="${twips(paragraph.before)}" w:after="${twips(after)}" ${spacing}/>` +
      `<w:ind w:left="${twips(paragraph.left)}" w:right="${twips(paragraph.right)}" ` +
      (paragraph.firstLine < 0
        ? `w:hanging="${twips(-paragraph.firstLine)}"/>`
        : `w:firstLine="${twips(paragraph.firstLine)}"/>`) +
      `<w:jc w:val="${paragraph.align}"/>` +
      markStyle +
      sectionXml +
      "</w:pPr>";

    let content = paragraph.breakBefore === "column" ? '<w:r><w:br w:type="column"/></w:r>' : "";
    for (const { picture, behind, wrap } of paragraph.floating) {
      content += await writePicture(picture, behind ? "behind" : "front", wrap);
    }
    if (paragraph.picture) content += await writePicture(paragraph.picture, "inline");
    content += paragraph.runs.map(writeRun).join("");

    return `<w:p>${properties}${content}</w:p>`;
  };

  /** An empty line of a fixed height, used where Word needs a paragraph. */
  const writeSpacer = (
    height: number,
    breakBefore: ParagraphBlock["breakBefore"] = null,
    sectionXml = ""
  ) =>
    `<w:p><w:pPr>${breakBefore === "page" ? "<w:pageBreakBefore/>" : ""}` +
    `<w:spacing w:before="0" w:after="0" w:line="${Math.max(20, twips(height))}" w:lineRule="exact"/>` +
    `<w:rPr><w:sz w:val="2"/></w:rPr>${sectionXml}</w:pPr>` +
    `${breakBefore === "column" ? '<w:r><w:br w:type="column"/></w:r>' : ""}</w:p>`;

  const writeTable = async ({ table, left, cells }: TableBlock) => {
    const { columns, rows } = table;
    const border = (side: string, color: string | null) =>
      color
        ? `<w:${side} w:val="single" w:sz="4" w:space="0" w:color="${color}"/>`
        : `<w:${side} w:val="nil"/>`;
    let xml =
      `<w:tbl><w:tblPr><w:tblW w:w="${twips(table.x1 - table.x0)}" w:type="dxa"/>` +
      `<w:tblInd w:w="${twips(left)}" w:type="dxa"/><w:tblLayout w:type="fixed"/>` +
      '<w:tblCellMar><w:left w:w="100" w:type="dxa"/><w:right w:w="60" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>' +
      columns
        .slice(1)
        .map((x, index) => `<w:gridCol w:w="${twips(x - columns[index])}"/>`)
        .join("") +
      "</w:tblGrid>";

    for (let row = 0; row + 1 < rows.length; row++) {
      xml += `<w:tr><w:trPr><w:trHeight w:val="${Math.max(20, twips(rows[row + 1] - rows[row] - 0.5))}" w:hRule="atLeast"/></w:trPr>`;

      for (const { cell, blocks } of cells
        .filter(({ cell }) => cell.row <= row && cell.row + cell.rowSpan > row)
        .sort((a, b) => a.cell.column - b.cell.column)) {
        const isStart = cell.row === row;
        const isEnd = cell.row + cell.rowSpan === row + 1;
        xml +=
          `<w:tc><w:tcPr><w:tcW w:w="${twips(cell.x1 - cell.x0)}" w:type="dxa"/>` +
          (cell.columnSpan > 1 ? `<w:gridSpan w:val="${cell.columnSpan}"/>` : "") +
          (cell.rowSpan > 1 ? `<w:vMerge${isStart ? ' w:val="restart"' : ""}/>` : "") +
          "<w:tcBorders>" +
          border("top", isStart ? cell.borders.top : null) +
          border("left", cell.borders.left) +
          border("bottom", isEnd ? cell.borders.bottom : null) +
          border("right", cell.borders.right) +
          "</w:tcBorders>" +
          (cell.shade ? `<w:shd w:val="clear" w:color="auto" w:fill="${cell.shade}"/>` : "") +
          "</w:tcPr>" +
          (isStart && blocks.length ? await writeBlocks(blocks) : writeSpacer(2)) +
          "</w:tc>";
      }
      xml += "</w:tr>";
    }

    return `${xml}</w:tbl>`;
  };

  const writeBlocks = async (blocks: Block[], sectionXml = ""): Promise<string> => {
    let xml = "";

    for (const [index, block] of blocks.entries()) {
      const next = blocks[index + 1];
      const isLast = index === blocks.length - 1;

      if (block.kind === "paragraph") {
        // Word tables have no space above, so the text before them adds it.
        const after =
          next?.kind === "table" && !next.breakBefore ? next.before : 0;
        xml += await writeParagraph(block, after, isLast ? sectionXml : "");
        continue;
      }

      const previous = blocks[index - 1];
      if (block.breakBefore || previous?.kind === "table" || (!previous && block.before > 1)) {
        xml += writeSpacer(block.before, block.breakBefore);
      }
      xml += await writeTable(block);
      if (isLast) xml += writeSpacer(1, null, sectionXml);
    }

    return xml;
  };

  // Header and footer
  let references = "";
  const contentTypes: string[] = [];
  const partRelationship = (kind: "header" | "footer", part: number) => {
    contentTypes.push(
      `<Override PartName="/word/${kind}${part}.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.${kind}+xml"/>`
    );
    return addRelationship(kind, `${kind}${part}.xml`);
  };
  for (const kind of ["header", "footer"] as const) {
    if (!document[kind].length) continue;
    const tag = kind === "header" ? "hdr" : "ftr";
    // Links would need their own file here, so header text stays plain.
    const blocks = document[kind].map((block) =>
      block.kind === "paragraph"
        ? { ...block, before: 0, heading: 0, runs: block.runs.map((run) => ({ ...run, link: null })) }
        : block
    );
    add(`word/${kind}1.xml`, `${XML}<w:${tag} ${NAMESPACES}>${await writeBlocks(blocks)}</w:${tag}>`);
    references += `<w:${kind}Reference w:type="default" r:id="${partRelationship(kind, 1)}"/>`;
    if (document.plainFirstPage) {
      add(`word/${kind}2.xml`, `${XML}<w:${tag} ${NAMESPACES}><w:p/></w:${tag}>`);
      references += `<w:${kind}Reference w:type="first" r:id="${partRelationship(kind, 2)}"/>`;
    }
  }

  // Body
  let body = "";
  for (const [index, section] of document.sections.entries()) {
    const sectionXml = writeSection(section, index === 0, references);
    const isLast = index === document.sections.length - 1;
    body += await writeBlocks(section.blocks, isLast ? "" : sectionXml);
    if (isLast) body += sectionXml;
  }

  const font = escapeXml(document.font);
  const headingStyles = [1, 2, 3, 4]
    .map(
      (level) =>
        `<w:style w:type="paragraph" w:styleId="Heading${level}"><w:name w:val="heading ${level}"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:uiPriority w:val="9"/><w:qFormat/><w:pPr><w:keepNext/><w:outlineLvl w:val="${level - 1}"/></w:pPr></w:style>`
    )
    .join("");

  add(
    "word/document.xml",
    `${XML}<w:document ${NAMESPACES}><w:body>${body}</w:body></w:document>`
  );
  add(
    "word/styles.xml",
    `${XML}<w:styles ${NAMESPACES}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="${font}" w:hAnsi="${font}" w:eastAsia="${font}" w:cs="${font}"/>` +
      `<w:sz w:val="${Math.round(document.size * 2)}"/><w:szCs w:val="${Math.round(document.size * 2)}"/></w:rPr></w:rPrDefault>` +
      '<w:pPrDefault><w:pPr><w:widowControl w:val="0"/><w:spacing w:before="0" w:after="0"/></w:pPr></w:pPrDefault></w:docDefaults>' +
      '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>' +
      '<w:style w:type="table" w:default="1" w:styleId="TableNormal"><w:name w:val="Normal Table"/><w:tblPr><w:tblInd w:w="0" w:type="dxa"/><w:tblCellMar><w:top w:w="0" w:type="dxa"/><w:left w:w="108" w:type="dxa"/><w:bottom w:w="0" w:type="dxa"/><w:right w:w="108" w:type="dxa"/></w:tblCellMar></w:tblPr></w:style>' +
      `${headingStyles}</w:styles>`
  );
  add(
    "word/settings.xml",
    `${XML}<w:settings ${NAMESPACES}><w:compat><w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="15"/></w:compat></w:settings>`
  );
  addRelationship("styles", "styles.xml");
  addRelationship("settings", "settings.xml");
  if (numberings.length) {
    add(
      "word/numbering.xml",
      `${XML}<w:numbering ${NAMESPACES}>${numberings.join("")}${numberings
        .map(
          (_, index) =>
            `<w:num w:numId="${index + 1}"><w:abstractNumId w:val="${index + 1}"/></w:num>`
        )
        .join("")}</w:numbering>`
    );
    addRelationship("numbering", "numbering.xml");
    contentTypes.push(
      '<Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/>'
    );
  }

  add(
    "word/_rels/document.xml.rels",
    `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${relationships.join("")}</Relationships>`
  );
  add(
    "_rels/.rels",
    `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${RELATIONSHIPS}/officeDocument" Target="word/document.xml"/></Relationships>`
  );
  const main = "application/vnd.openxmlformats-officedocument.wordprocessingml";
  files.unshift({
    name: "[Content_Types].xml",
    data: new TextEncoder().encode(
      `${XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>' +
        '<Default Extension="png" ContentType="image/png"/><Default Extension="jpg" ContentType="image/jpeg"/>' +
        `<Override PartName="/word/document.xml" ContentType="${main}.document.main+xml"/>` +
        `<Override PartName="/word/styles.xml" ContentType="${main}.styles+xml"/>` +
        `<Override PartName="/word/settings.xml" ContentType="${main}.settings+xml"/>` +
        `${contentTypes.join("")}</Types>`
    ),
  });

  return createZip(files);
}
