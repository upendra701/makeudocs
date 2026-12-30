import { PDFDocument } from "pdf-lib";

export type PictureSettings = {
  scale: number;
  quality: number;
};

/**
 * Redraws every page as a JPEG. This can shrink PDFs that have no large
 * images, but the text can no longer be selected and links stop working.
 *
 * Stronger settings are tried only while the result is not smaller than
 * the original. Returns the smallest PDF produced.
 */
export async function convertPagesToPictures(
  data: Uint8Array,
  attempts: PictureSettings[],
  onProgress: (fraction: number) => void
): Promise<{ bytes: Uint8Array; pageCount: number }> {
  const originalSize = data.byteLength;
  const pdfjsLib = await import("pdfjs-dist");
  const pdfjsBaseUrl = `https://unpkg.com/pdfjs-dist@${pdfjsLib.version}/`;

  pdfjsLib.GlobalWorkerOptions.workerSrc = `${pdfjsBaseUrl}build/pdf.worker.min.mjs`;

  const loadingTask = pdfjsLib.getDocument({
    data,
    useWasm: true,
    wasmUrl: `${pdfjsBaseUrl}wasm/`,
    useWorkerFetch: true,
    isImageDecoderSupported: false,
  });

  try {
    const source = await loadingTask.promise;
    const pageCount = source.numPages;
    let best: Uint8Array | null = null;

    for (let attempt = 0; attempt < attempts.length; attempt++) {
      const { scale, quality } = attempts[attempt];
      const output = await PDFDocument.create();

      for (let pageNumber = 1; pageNumber <= pageCount; pageNumber++) {
        const page = await source.getPage(pageNumber);
        const pageSize = page.getViewport({ scale: 1 });
        const viewport = page.getViewport({ scale });
        const canvas = document.createElement("canvas");
        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);

        const context = canvas.getContext("2d", { alpha: false });
        if (!context) {
          throw new Error(`Unable to prepare page ${pageNumber}.`);
        }

        context.fillStyle = "#ffffff";
        context.fillRect(0, 0, canvas.width, canvas.height);

        await page.render({ canvas, canvasContext: context, viewport }).promise;

        const blob = await new Promise<Blob | null>((resolve) =>
          canvas.toBlob(resolve, "image/jpeg", quality)
        );
        canvas.width = 0;
        canvas.height = 0;

        if (!blob) {
          throw new Error(`Unable to compress page ${pageNumber}.`);
        }

        const image = await output.embedJpg(await blob.arrayBuffer());
        // Keep the real page size so the PDF still prints correctly.
        const size = { width: pageSize.width, height: pageSize.height };
        output
          .addPage([size.width, size.height])
          .drawImage(image, { x: 0, y: 0, ...size });

        onProgress((attempt + pageNumber / pageCount) / attempts.length);
        await new Promise<void>((resolve) => setTimeout(resolve, 0));
      }

      const bytes = await output.save({ useObjectStreams: true });
      if (!best || bytes.length < best.length) best = bytes;
      if (best.length < originalSize) break;
    }

    if (!best) throw new Error("Unable to compress this PDF.");
    return { bytes: best, pageCount };
  } finally {
    await loadingTask.destroy();
  }
}
