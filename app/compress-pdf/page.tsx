"use client";

import { ChangeEvent, useState } from "react";
import { compressPdfImages } from "./lib/compressPdf";
import type { ImageSettings } from "./lib/compressPdf";
import { convertPagesToPictures } from "./lib/pagesToPictures";
import type { PictureSettings } from "./lib/pagesToPictures";

type CompressionMode = "balanced" | "strong" | "maximum";
type CompressionMethod = "images" | "pictures";

const COMPRESSION_SETTINGS: Record<
  CompressionMode,
  {
    label: string;
    description: string;
    images: ImageSettings;
    pictures: PictureSettings;
  }
> = {
  balanced: {
    label: "Balanced",
    description: "Good quality with a useful size reduction.",
    images: { photoDpi: 150, textDpi: 200, quality: 0.75 },
    pictures: { scale: 1.35, quality: 0.78 },
  },
  strong: {
    label: "Strong",
    description: "Smaller file with some loss of image quality.",
    images: { photoDpi: 110, textDpi: 150, quality: 0.6 },
    pictures: { scale: 1.1, quality: 0.62 },
  },
  maximum: {
    label: "Maximum",
    description: "Smallest file. Images may look soft.",
    images: { photoDpi: 80, textDpi: 120, quality: 0.45 },
    pictures: { scale: 0.9, quality: 0.48 },
  },
};

const MODES: CompressionMode[] = ["balanced", "strong", "maximum"];

/** Below this saving, the page suggests other ways to get a smaller file. */
const SMALL_REDUCTION_PERCENT = 10;

function getErrorMessage(error: unknown, method: CompressionMethod) {
  const text = error instanceof Error ? `${error.name} ${error.message}` : "";

  if (/PasswordException|password/i.test(text)) {
    return "This PDF needs a password to open. Remove the password first, then try again.";
  }

  if (method === "images" && /encrypted/i.test(text)) {
    return "This PDF is protected, so its images cannot be compressed separately.";
  }

  if (/InvalidPDF|No PDF header|Failed to parse/i.test(text)) {
    return "This file could not be read. It may be damaged or not a PDF.";
  }

  return "Unable to compress this PDF. Please try another file.";
}

export default function CompressPdfPage() {
  const [file, setFile] = useState<File | null>(null);
  const [compressedSize, setCompressedSize] = useState(0);
  const [mode, setMode] = useState<CompressionMode>("balanced");
  const [isCompressing, setIsCompressing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState("");
  const [compressedBlob, setCompressedBlob] = useState<Blob | null>(null);
  const [usedMethod, setUsedMethod] = useState<CompressionMethod>("images");
  const [canUsePictures, setCanUsePictures] = useState(false);

  const fileName = file?.name ?? "";
  const originalSize = file?.size ?? 0;

  const formatBytes = (bytes: number) => {
    if (bytes === 0) return "0 B";

    const units = ["B", "KB", "MB", "GB"];
    const index = Math.floor(Math.log(bytes) / Math.log(1024));

    return `${(bytes / Math.pow(1024, index)).toFixed(
      index === 0 ? 0 : 2
    )} ${units[index]}`;
  };

  const reduction =
    originalSize > 0 && compressedSize > 0
      ? Math.max(
          0,
          Math.round(
            ((originalSize - compressedSize) / originalSize) * 100
          )
        )
      : 0;

  const clearResult = () => {
    setError("");
    setProgress(0);
    setCompressedSize(0);
    setCompressedBlob(null);
    setCanUsePictures(false);
  };

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const selectedFile = event.target.files?.[0];
    // Lets the same file be chosen again later.
    event.target.value = "";

    if (!selectedFile) return;

    clearResult();
    setFile(selectedFile);
  };

  const compressPdf = async (method: CompressionMethod) => {
    if (!file) {
      setError("Please select a PDF file first.");
      return;
    }

    clearResult();
    setIsCompressing(true);

    try {
      const data = new Uint8Array(await file.arrayBuffer());
      const showProgress = (fraction: number) =>
        setProgress(Math.min(99, Math.round(fraction * 100)));

      const { bytes } =
        method === "images"
          ? await compressPdfImages(
              data,
              COMPRESSION_SETTINGS[mode].images,
              showProgress
            )
          : await convertPagesToPictures(
              data,
              MODES.slice(MODES.indexOf(mode)).map(
                (key) => COMPRESSION_SETTINGS[key].pictures
              ),
              showProgress
            );

      setProgress(100);

      if (bytes.length >= file.size) {
        setError(
          method === "images"
            ? "This PDF is already well compressed, so its size could not be reduced."
            : "Turning the pages into pictures would make this PDF larger, so the original is the best version."
        );
        setCanUsePictures(method === "images");
        return;
      }

      setCompressedBlob(
        new Blob([bytes as BlobPart], { type: "application/pdf" })
      );
      setCompressedSize(bytes.length);
      setUsedMethod(method);
      setCanUsePictures(
        method === "images" &&
          bytes.length > file.size * (1 - SMALL_REDUCTION_PERCENT / 100)
      );
    } catch (err) {
      console.error("PDF compression failed:", err);
      setError(getErrorMessage(err, method));
      setCanUsePictures(
        method === "images" &&
          err instanceof Error &&
          /encrypted/i.test(err.message)
      );
    } finally {
      setIsCompressing(false);
    }
  };

  const downloadCompressedPdf = () => {
    if (!compressedBlob) return;

    const url = URL.createObjectURL(compressedBlob);
    const link = document.createElement("a");

    const baseName =
      fileName
        .replace(/\.pdf$/i, "")
        .replace(/[<>:"/\\|?*]+/g, "_")
        .trim() || "compressed";

    link.href = url;
    link.download = `${baseName}-compressed.pdf`;

    document.body.appendChild(link);
    link.click();
    link.remove();

    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <main className="min-h-screen bg-zinc-50 px-6 py-10">
      <div className="mx-auto max-w-5xl">
        {/* Header */}
        <div className="text-center">
          <p className="text-sm font-semibold uppercase tracking-wider text-blue-600">
            MakeUdocs
          </p>

          <h1 className="mt-2 text-4xl font-bold tracking-tight text-zinc-900">
            Compress PDF
          </h1>

          <p className="mx-auto mt-4 max-w-2xl text-zinc-600">
            Reduce PDF file size directly in your browser.
            Your file stays on your device.
          </p>
        </div>

        {/* Upload */}
        <section className="mt-10 rounded-3xl border border-zinc-200 bg-white p-8 shadow-sm">
          <label
            htmlFor="compress-pdf-file"
            className="mx-auto flex max-w-xl cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-zinc-300 px-6 py-12 text-center transition hover:border-blue-400 hover:bg-blue-50"
          >
            <div className="text-4xl">🗜️</div>

            <h2 className="mt-4 text-lg font-semibold text-zinc-900">
              Select a PDF
            </h2>

            <p className="mt-2 text-sm text-zinc-500">
              Choose a PDF to compress.
            </p>

            <span className="mt-6 rounded-xl bg-blue-600 px-6 py-3 font-semibold text-white">
              Choose PDF
            </span>

            <input
              id="compress-pdf-file"
              type="file"
              accept="application/pdf,.pdf"
              onChange={handleFileChange}
              disabled={isCompressing}
              className="hidden"
            />
          </label>

          {fileName && (
            <div className="mx-auto mt-6 max-w-xl rounded-xl bg-zinc-50 p-4 text-center">
              <p className="text-sm font-medium text-zinc-900">
                {fileName}
              </p>

              <p className="mt-1 text-xs text-zinc-500">
                Original size: {formatBytes(originalSize)}
              </p>
            </div>
          )}
        </section>

        {/* Compression options */}
        {fileName && (
          <section className="mt-8 rounded-3xl border border-zinc-200 bg-white p-8 shadow-sm">
            <h2 className="text-xl font-bold text-zinc-900">
              Choose compression
            </h2>

            <p className="mt-2 text-sm leading-6 text-zinc-500">
              Only the images are compressed. Text stays sharp, and you can
              still select and search it.
            </p>

            <div className="mt-5 grid gap-4 sm:grid-cols-3">
              {(
                Object.entries(COMPRESSION_SETTINGS) as [
                  CompressionMode,
                  (typeof COMPRESSION_SETTINGS)[CompressionMode]
                ][]
              ).map(([key, setting]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setMode(key)}
                  aria-pressed={mode === key}
                  disabled={isCompressing}
                  className={`rounded-2xl border p-5 text-left transition ${
                    mode === key
                      ? "border-blue-500 bg-blue-50 ring-2 ring-blue-100"
                      : "border-zinc-200 bg-white hover:border-blue-300 hover:bg-zinc-50"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-zinc-900">
                      {setting.label}
                    </span>

                    <span
                      className={`h-4 w-4 rounded-full border-2 ${
                        mode === key
                          ? "border-blue-600 bg-blue-600"
                          : "border-zinc-300"
                      }`}
                    />
                  </div>

                  <p className="mt-2 text-sm leading-6 text-zinc-500">
                    {setting.description}
                  </p>
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => compressPdf("images")}
              disabled={isCompressing}
              className="mt-7 w-full rounded-xl bg-blue-600 px-6 py-4 font-semibold text-white shadow-lg transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-zinc-400"
            >
              {isCompressing
                ? `Compressing... ${progress}%`
                : "Compress PDF"}
            </button>

            {isCompressing && (
              <div className="mt-5">
                <div className="flex justify-between text-xs font-medium text-zinc-500">
                  <span>Processing PDF</span>

                  <span>{progress}%</span>
                </div>

                <div className="mt-2 h-2 overflow-hidden rounded-full bg-zinc-200">
                  <div
                    className="h-full rounded-full bg-blue-600 transition-all duration-200"
                    style={{ width: `${progress}%` }}
                  />
                </div>
              </div>
            )}
          </section>
        )}

        {/* Result */}
        {compressedBlob && (
          <section className="mt-8 rounded-3xl border border-green-200 bg-white p-8 shadow-sm">
            <div className="text-center">
              <div className="text-4xl">✅</div>

              <h2 className="mt-4 text-2xl font-bold text-zinc-900">
                PDF compressed successfully
              </h2>

              <p className="mx-auto mt-3 max-w-xl text-sm text-zinc-500">
                {usedMethod === "images"
                  ? "Your text, links and page sizes are unchanged. Only the images were compressed."
                  : "Each page is now a picture, so the text can no longer be selected or searched."}
              </p>

              <div className="mx-auto mt-6 grid max-w-2xl gap-4 sm:grid-cols-3">
                <div className="rounded-2xl bg-zinc-50 p-5">
                  <p className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
                    Original
                  </p>
                  <p className="mt-2 text-xl font-bold text-zinc-900">
                    {formatBytes(originalSize)}
                  </p>
                </div>

                <div className="rounded-2xl bg-blue-50 p-5">
                  <p className="text-xs font-semibold uppercase tracking-wide text-blue-600">
                    Compressed
                  </p>
                  <p className="mt-2 text-xl font-bold text-zinc-900">
                    {formatBytes(compressedSize)}
                  </p>
                </div>

                <div className="rounded-2xl bg-green-50 p-5">
                  <p className="text-xs font-semibold uppercase tracking-wide text-green-600">
                    Reduction
                  </p>
                  <p className="mt-2 text-xl font-bold text-zinc-900">
                    {reduction}%
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={downloadCompressedPdf}
                className="mt-7 rounded-xl bg-blue-600 px-7 py-4 font-semibold text-white shadow-lg transition hover:bg-blue-700"
              >
                Download Compressed PDF
              </button>
            </div>
          </section>
        )}

        {error && (
          <div className="mt-8 rounded-xl border border-red-200 bg-red-50 p-4 text-center text-sm text-red-700">
            {error}
          </div>
        )}

        {/* Fallback for PDFs without large images */}
        {canUsePictures && (
          <section className="mt-8 rounded-3xl border border-amber-200 bg-amber-50 p-8 text-center">
            <h2 className="text-lg font-bold text-zinc-900">
              Need a smaller file?
            </h2>

            <p className="mx-auto mt-2 max-w-2xl text-sm leading-6 text-zinc-600">
              MakeUdocs can try turning each page into a picture. The text can
              then no longer be selected or searched, and links and form fields
              stop working.
            </p>

            <button
              type="button"
              onClick={() => compressPdf("pictures")}
              className="mt-5 rounded-xl border border-amber-300 bg-white px-6 py-3 font-semibold text-zinc-900 transition hover:bg-amber-100"
            >
              Turn pages into pictures
            </button>
          </section>
        )}

        {/* Privacy */}
        <section className="mt-8 rounded-3xl border border-blue-100 bg-blue-50 p-8 text-center">
          <div className="text-3xl">🔒</div>

          <h3 className="mt-4 text-xl font-bold text-zinc-900">
            Your PDF stays in your browser
          </h3>

          <p className="mx-auto mt-2 max-w-2xl text-sm leading-6 text-zinc-600">
            MakeUdocs processes the PDF locally. No upload to a
            MakeUdocs server is required for this workflow.
          </p>
        </section>
      </div>
    </main>
  );
}