import { PDFDocument } from "pdf-lib";
import { collectTextBoxes, createTextLayer, type TextBox } from "./textLayer";

export async function convertRenderedDocxToPdf(container: HTMLElement): Promise<Uint8Array> {
  const html2canvas = (await import("html2canvas")).default;

  const getElementRect = (element: HTMLElement) => element.getBoundingClientRect();

  const isVisible = (element: HTMLElement) => {
    const rect = getElementRect(element);
    const computed = window.getComputedStyle(element);
    return (
      rect.width > 200 &&
      rect.height > 200 &&
      computed.display !== "none" &&
      computed.visibility !== "hidden"
    );
  };

  const wrapper =
    container.querySelector<HTMLElement>(".docx-wrapper") ??
    container.querySelector<HTMLElement>(".docx-preview-wrapper") ??
    container.querySelector<HTMLElement>('[class$="-wrapper"]');

  let pages: HTMLElement[] = wrapper
    ? Array.from(wrapper.children).filter(
        (element): element is HTMLElement =>
          element.tagName.toLowerCase() === "section" && isVisible(element as HTMLElement)
      )
    : [];

  if (pages.length === 0) {
    pages = Array.from(container.children).filter(
      (element): element is HTMLElement =>
        element.tagName.toLowerCase() === "section" && isVisible(element as HTMLElement)
    );
  }

  if (pages.length === 0) {
    const sections = Array.from(container.querySelectorAll<HTMLElement>("section")).filter(isVisible);
    pages = sections.filter(
      (element) =>
        !sections.some((parent) => parent !== element && parent.contains(element))
    );
  }

  if (pages.length === 0) {
    throw new Error("No rendered Word pages were found.");
  }

  await new Promise<void>((resolve) =>
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
  );

  const pdf = await PDFDocument.create();
  const A4_WIDTH_PT = 595.28;
  const A4_HEIGHT_PT = 841.89;
  const renderScale = 3;
  const textLayer = createTextLayer(pdf);

  const captureEditableState = (page: HTMLElement) =>
    Array.from(page.querySelectorAll<HTMLElement>('[contenteditable="true"]')).map(
      (element) => ({
        element,
        value: element.getAttribute("contenteditable"),
      })
    );

  const restoreEditableState = (
    elements: ReturnType<typeof captureEditableState>
  ) => {
    elements.forEach(({ element, value }) => {
      if (value === null) element.removeAttribute("contenteditable");
      else element.setAttribute("contenteditable", value);
    });
  };

  const addSliceToA4Pdf = async (
    sourceCanvas: HTMLCanvasElement,
    sourceY: number,
    sourceHeight: number,
    textBoxes: TextBox[],
    topMargin = 0
  ) => {
    if (sourceHeight <= 1) return;

    const outputCanvas = document.createElement("canvas");
    outputCanvas.width = sourceCanvas.width;
    outputCanvas.height = Math.ceil(sourceHeight);

    const context = outputCanvas.getContext("2d");
    if (!context) throw new Error("Unable to create PDF canvas context.");

    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, outputCanvas.width, outputCanvas.height);

    context.drawImage(
      sourceCanvas,
      0,
      sourceY,
      sourceCanvas.width,
      sourceHeight,
      0,
      0,
      sourceCanvas.width,
      sourceHeight
    );

    const imageData = outputCanvas.toDataURL("image/png");
    const image = await pdf.embedPng(imageData);
    const pdfPage = pdf.addPage([A4_WIDTH_PT, A4_HEIGHT_PT]);
    const canvasToPt = A4_WIDTH_PT / sourceCanvas.width;
    const renderedHeightPt = sourceHeight * canvasToPt;

    pdfPage.drawImage(image, {
      x: 0,
      y: A4_HEIGHT_PT - topMargin * canvasToPt - renderedHeightPt,
      width: A4_WIDTH_PT,
      height: renderedHeightPt,
    });

    const offsetY = sourceY / renderScale;
    const boxesOnPage = textBoxes.filter((box) => {
      const middle = box.top + box.height / 2;
      return middle >= offsetY && middle < offsetY + sourceHeight / renderScale;
    });
    textLayer.draw(pdfPage, boxesOnPage, canvasToPt * renderScale, offsetY - topMargin / renderScale);
  };

  // html2canvas measures font baselines with an inline image added to the body.
  // The site's global "img { display: block }" breaks that and pushes text down.
  const baselineFix = document.createElement("style");
  baselineFix.textContent = "body > div > img { display: inline !important; }";
  document.head.appendChild(baselineFix);

  try {
    for (let index = 0; index < pages.length; index++) {
      const page = pages[index];
      const originalRect = page.getBoundingClientRect();
      if (originalRect.width <= 0 || originalRect.height <= 0) continue;

      const editableElements = captureEditableState(page);
      const activeElement = document.activeElement as HTMLElement | null;

      window.getSelection()?.removeAllRanges();
      editableElements.forEach(({ element }) => element.setAttribute("contenteditable", "false"));
      activeElement?.blur();

      try {
        let textBoxes: TextBox[] = [];
        const canvas = await html2canvas(page, {
          scale: renderScale,
          useCORS: true,
          allowTaint: false,
          backgroundColor: "#ffffff",
          logging: false,
          imageTimeout: 20000,
          scrollX: 0,
          scrollY: 0,
          onclone: (clonedDocument, clonedPage) => {
            clonedDocument.querySelectorAll("section").forEach((element) => {
              (element as HTMLElement).style.boxShadow = "none";
            });

            // Measure the copy that is drawn, so the text lines up with the picture.
            textBoxes = collectTextBoxes(clonedPage);
          },
        });

        const a4MaxCanvasHeight = (canvas.width * A4_HEIGHT_PT) / A4_WIDTH_PT;

        if (canvas.height <= a4MaxCanvasHeight + 8) {
          await addSliceToA4Pdf(canvas, 0, canvas.height, textBoxes);
          continue;
        }

        const pageRect = page.getBoundingClientRect();
        const cssToCanvasScale = canvas.height / Math.max(1, pageRect.height);
        // Repeat the document's own margins wherever a long page is split.
        const pageStyle = window.getComputedStyle(page);
        const topMargin = (parseFloat(pageStyle.paddingTop) || 0) * cssToCanvasScale;
        const bottomMargin = (parseFloat(pageStyle.paddingBottom) || 0) * cssToCanvasScale;
        const contentBottom = canvas.height - bottomMargin;
        const fullPageContentHeight = a4MaxCanvasHeight - topMargin - bottomMargin;

        const tables = Array.from(
          page.querySelectorAll<HTMLTableElement>("table")
        );
        const isDocxHeading = (element: HTMLElement) =>
          /^H[1-6]$/.test(element.tagName) ||
          /^docx-preview_heading\d+$/.test(
            typeof element.className === "string"
              ? element.className
              : ""
          );

        const atomicNodes = Array.from(
          page.querySelectorAll<HTMLElement>(
            "p, h1, h2, h3, h4, h5, h6, li, blockquote, pre, table"
          )
        ).filter((element) => {
          // Anything inside a table is controlled by the table itself.
          if (element.closest("table") && element.tagName !== "TABLE") {
            return false;
          }

          return true;
        });

        const boundaries = new Set<number>([0, canvas.height]);

        const addBoundary = (y: number) => {
          if (y > 10 && y < canvas.height - 10) {
            boundaries.add(Math.round(y));
          }
        };

        // Normal blocks remain atomic.
        //
        // Headings are special: their top remains a valid boundary,
        // but their bottom is intentionally NOT a boundary.
        //
        // This keeps a heading together with the content that follows it.
        // Otherwise a page could end with:
        //
        //   9. Relevant Libraries
        //
        // and the actual list could begin on the next page.
        atomicNodes.forEach((el) => {
          const r = el.getBoundingClientRect();

          const top =
            (r.top - pageRect.top) * cssToCanvasScale;

          const bottom =
            (r.bottom - pageRect.top) * cssToCanvasScale;

          addBoundary(top);

          const isHeading = isDocxHeading(el);

          if (!isHeading) {
            addBoundary(bottom + 2);
          }
        });

        // Normal-sized tables remain completely atomic.
        //
        // Only a table that is itself taller than one A4 page
        // receives internal row boundaries.
        tables.forEach((table) => {
          const tableRect = table.getBoundingClientRect();

          const tableHeight =
            tableRect.height * cssToCanvasScale;

          if (tableHeight <= fullPageContentHeight + 8) {
            return;
          }

          const rows = Array.from(
            table.querySelectorAll<HTMLTableRowElement>("tr")
          );

          rows.forEach((row) => {
            const rowRect = row.getBoundingClientRect();

            const rowTop =
              (rowRect.top - pageRect.top) * cssToCanvasScale;

            const rowBottom =
              (rowRect.bottom - pageRect.top) * cssToCanvasScale;

            addBoundary(rowTop);
            addBoundary(rowBottom + 2);
          });
        });
        const sortedBoundaries = Array.from(boundaries).sort((a, b) => a - b);
        let currentY = 0;

        while (currentY < canvas.height - 2) {
          // The first piece already includes the top margin.
          const pageTopMargin = currentY === 0 ? 0 : topMargin;
          // Never break before the first block, which would leave a blank page.
          const pageContentTop = currentY === 0 ? topMargin : currentY;
          const availableHeight = a4MaxCanvasHeight - pageTopMargin - bottomMargin;
          const maxAllowedY = currentY + availableHeight;

          if (maxAllowedY >= contentBottom - 2) {
            await addSliceToA4Pdf(canvas, currentY, canvas.height - currentY, textBoxes, pageTopMargin);
            break;
          }

          // -------------------------------------------------
          // Table look-ahead
          //
          // If a normal-sized table starts before the A4
          // boundary but ends after it, do not cut through
          // the table. Move the whole table to the next page.
          //
          // Oversized tables are intentionally excluded here;
          // their row boundaries remain available for splitting.
          // -------------------------------------------------

          // -------------------------------------------------
          // Atomic block look-ahead
          //
          // If a normal text block crosses the A4 boundary,
          // do not slice through the middle of that block.
          //
          // This protects paragraphs, headings, list items,
          // blockquotes, and preformatted text.
          // Tables are handled separately below.
          // -------------------------------------------------

          // -------------------------------------------------
          // Heading + next-block look-ahead
          //
          // A heading should stay with the first content block
          // that follows it. If that following block cannot fit
          // on the current A4 page, move the heading as well.
          // -------------------------------------------------

          let headingBreakY: number | null = null;

          for (let i = 0; i < atomicNodes.length - 1; i++) {
            const heading = atomicNodes[i];

            if (!isDocxHeading(heading)) {
              continue;
            }

            const nextNode = atomicNodes[i + 1];

            const headingRect = heading.getBoundingClientRect();
            const nextRect = nextNode.getBoundingClientRect();

            const headingTop =
              (headingRect.top - pageRect.top) * cssToCanvasScale;

            const nextBottom =
              (nextRect.bottom - pageRect.top) * cssToCanvasScale;

            const headingIsOnCurrentPage =
              headingTop > pageContentTop + 10 &&
              headingTop < maxAllowedY;

            // A block taller than a page has to be split anyway.
            const followingBlockDoesNotFit =
              nextBottom > maxAllowedY &&
              nextBottom - headingTop <= fullPageContentHeight;

            if (
              headingIsOnCurrentPage &&
              followingBlockDoesNotFit
            ) {
              headingBreakY =
                headingBreakY === null
                  ? headingTop
                  : Math.min(headingBreakY, headingTop);
            }
          }
          let atomicBreakY: number | null = null;

          for (const node of atomicNodes) {
            if (node.tagName === "TABLE") {
              continue;
            }

            const nodeRect = node.getBoundingClientRect();

            const nodeTop =
              (nodeRect.top - pageRect.top) * cssToCanvasScale;

            const nodeBottom =
              (nodeRect.bottom - pageRect.top) * cssToCanvasScale;

            const startsAfterCurrentPage =
              nodeTop > pageContentTop + 10;

            const crossesPageBoundary =
              nodeTop < maxAllowedY &&
              nodeBottom > maxAllowedY;

            if (
              startsAfterCurrentPage &&
              crossesPageBoundary
            ) {
              atomicBreakY =
                atomicBreakY === null
                  ? nodeTop
                  : Math.min(atomicBreakY, nodeTop);
            }
          }
          let tableBreakY: number | null = null;

          for (const table of tables) {
            const tableRect = table.getBoundingClientRect();

            const tableTop =
              (tableRect.top - pageRect.top) * cssToCanvasScale;

            const tableBottom =
              (tableRect.bottom - pageRect.top) * cssToCanvasScale;

            const tableHeight =
              tableRect.height * cssToCanvasScale;

            const isNormalSizedTable =
              tableHeight <= fullPageContentHeight + 8;

            const startsAfterCurrentPage =
              tableTop > pageContentTop + 10;

            const crossesPageBoundary =
              tableTop < maxAllowedY &&
              tableBottom > maxAllowedY;

            if (
              isNormalSizedTable &&
              startsAfterCurrentPage &&
              crossesPageBoundary
            ) {
              // Keep the table with the section heading that introduces it.
              //
              // The DOCX preview uses one article for the whole document,
              // so we deliberately search only the preceding heading rather
              // than treating the article itself as an atomic block.
              const precedingHeadings = Array.from(
                page.querySelectorAll<HTMLElement>("h1, h2, h3, h4, h5, h6")
              )
                .map((heading) => {
                  const rect = heading.getBoundingClientRect();

                  return {
                    heading,
                    top:
                      (rect.top - pageRect.top) * cssToCanvasScale,
                    bottom:
                      (rect.bottom - pageRect.top) * cssToCanvasScale,
                  };
                })
                .filter(
                  (item) =>
                    item.bottom <= tableTop + 4 &&
                    item.top > pageContentTop + 10
                );

              const nearestHeading =
                precedingHeadings.length > 0
                  ? precedingHeadings[precedingHeadings.length - 1]
                  : null;

              const sectionBreakY =
                nearestHeading?.top ?? tableTop;

              tableBreakY =
                tableBreakY === null
                  ? sectionBreakY
                  : Math.min(tableBreakY, sectionBreakY);
            }
          }

          const candidates = sortedBoundaries.filter(
            (b) => b > currentY + availableHeight * 0.4 && b <= maxAllowedY
          );

          let chosenY: number;

          if (headingBreakY !== null) {
            chosenY = headingBreakY;
          } else if (atomicBreakY !== null) {
            chosenY = atomicBreakY;
          } else if (tableBreakY !== null) {
            chosenY = tableBreakY;
          } else if (candidates.length > 0) {
            chosenY = candidates[candidates.length - 1];
          } else {
            const backwardsCandidate = sortedBoundaries
              .filter((b) => b > pageContentTop + 10 && b <= maxAllowedY)
              .pop();
            chosenY = backwardsCandidate ?? maxAllowedY;
          }

          await addSliceToA4Pdf(canvas, currentY, chosenY - currentY, textBoxes, pageTopMargin);
          currentY = chosenY;
        }
      } finally {
        restoreEditableState(editableElements);
      }
    }

  } finally {
    baselineFix.remove();
  }

  textLayer.finish();
  return pdf.save();
}
