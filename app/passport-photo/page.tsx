"use client";

import {
  ChangeEvent,
  PointerEvent as ReactPointerEvent,
  useEffect,
  useRef,
  useState,
} from "react";

type CompressionOption = "best" | "500" | "200" | "100";

type BorderOption = "none" | "white" | "black";

type PhotoSize = {
  id: string;
  label: string;
  widthMm: number;
  heightMm: number;
  widthPx: number;
  heightPx: number;
};

const PHOTO_SIZES: PhotoSize[] = [
  {
    id: "india",
    label: "India Passport",
    widthMm: 35,
    heightMm: 45,
    widthPx: 413,
    heightPx: 531,
  },
  {
    id: "square",
    label: "2 × 2 inch",
    widthMm: 51,
    heightMm: 51,
    widthPx: 600,
    heightPx: 600,
  },
];

const PREVIEW_WIDTH = 350;
const MAX_ZOOM = 3;
const PRINT_DPI = 300;

const BORDER_OPTIONS: {
  id: BorderOption;
  label: string;
  swatch: string;
}[] = [
  { id: "none", label: "No border", swatch: "bg-sky-200" },
  {
    id: "white",
    label: "White border",
    swatch: "border-[5px] border-white bg-sky-200 ring-1 ring-zinc-400",
  },
  {
    id: "black",
    label: "Black line",
    swatch: "border-2 border-black bg-sky-200",
  },
];

const mmToPx = (mm: number) => Math.round((mm / 25.4) * PRINT_DPI);

/*
 * The border is drawn inside the photo edges, so the final photo keeps its
 * exact size. The white border gets a thin grey edge to show where to cut.
 */
function drawBorder(
  context: CanvasRenderingContext2D,
  width: number,
  height: number,
  border: BorderOption
) {
  const frame = (color: string, size: number) => {
    context.fillStyle = color;
    context.fillRect(0, 0, width, size);
    context.fillRect(0, height - size, width, size);
    context.fillRect(0, 0, size, height);
    context.fillRect(width - size, 0, size, height);
  };

  if (border === "white") {
    frame("#ffffff", mmToPx(2));
    frame("#a1a1aa", 2);
  } else if (border === "black") {
    frame("#000000", mmToPx(0.5));
  }
}

// A 4 × 6 inch photo sheet on its side, at 300 DPI.
const SHEET_WIDTH = 6 * PRINT_DPI;
const SHEET_HEIGHT = 4 * PRINT_DPI;
const SHEET_GAP = mmToPx(1.7);
const SHEET_MARGIN = mmToPx(3);

/** As many exact-size photos as fit, centred, with room to cut between them. */
function getSheetLayout({ widthPx, heightPx }: PhotoSize) {
  const fit = (sheet: number, photo: number) =>
    Math.floor(
      (sheet - 2 * SHEET_MARGIN + SHEET_GAP) / (photo + SHEET_GAP)
    );
  const start = (sheet: number, photo: number, count: number) =>
    Math.round((sheet - count * photo - (count - 1) * SHEET_GAP) / 2);

  const columns = fit(SHEET_WIDTH, widthPx);
  const rows = fit(SHEET_HEIGHT, heightPx);
  const left = start(SHEET_WIDTH, widthPx, columns);
  const top = start(SHEET_HEIGHT, heightPx, rows);

  return Array.from({ length: columns * rows }, (_, index) => ({
    x: left + (index % columns) * (widthPx + SHEET_GAP),
    y: top + Math.floor(index / columns) * (heightPx + SHEET_GAP),
  }));
}

function drawSheet(
  sheet: HTMLCanvasElement,
  photo: HTMLCanvasElement,
  size: PhotoSize,
  border: BorderOption,
  scale = 1
) {
  const context = sheet.getContext("2d");

  if (!context) return false;

  sheet.width = SHEET_WIDTH * scale;
  sheet.height = SHEET_HEIGHT * scale;
  context.scale(scale, scale);
  context.imageSmoothingQuality = "high";
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, SHEET_WIDTH, SHEET_HEIGHT);

  for (const { x, y } of getSheetLayout(size)) {
    // A thin line just outside the photo shows where to cut. The white
    // border already has one.
    if (border !== "white") {
      context.fillStyle = "#a1a1aa";
      context.fillRect(x - 1, y - 1, size.widthPx + 2, size.heightPx + 2);
    }

    context.drawImage(photo, x, y, size.widthPx, size.heightPx);
  }

  return true;
}

/*
 * Browsers save canvas JPEGs without a print size. Write 300 DPI into the
 * JFIF header so the photo prints at its real size in millimetres.
 */
async function withPrintDpi(blob: Blob): Promise<Blob> {
  const bytes = new Uint8Array(await blob.arrayBuffer());

  const hasJfifHeader =
    bytes.length > 18 &&
    bytes[0] === 0xff &&
    bytes[1] === 0xd8 &&
    bytes[2] === 0xff &&
    bytes[3] === 0xe0 &&
    String.fromCharCode(...bytes.subarray(6, 10)) === "JFIF";

  if (!hasJfifHeader) return blob;

  const view = new DataView(bytes.buffer);
  view.setUint8(13, 1); // Density unit: dots per inch.
  view.setUint16(14, PRINT_DPI);
  view.setUint16(16, PRINT_DPI);

  return new Blob([bytes], { type: "image/jpeg" });
}

function AdjustmentSlider({
  label,
  value,
  min,
  max,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
}) {
  return (
    <div>
      <div className="flex items-center justify-between">
        <label className="text-sm font-medium text-zinc-700">
          {label}
        </label>

        <span className="text-xs font-semibold text-zinc-500">
          {value > 0 ? `+${value}` : value}
        </span>
      </div>

      <input
        type="range"
        min={min}
        max={max}
        step="1"
        value={value}
        onChange={(event) =>
          onChange(Number(event.target.value))
        }
        className="mt-2 w-full accent-blue-600"
      />
    </div>
  );
}

export default function PassportPhotoPage() {
  const imageRef = useRef<HTMLImageElement | null>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const sheetPreviewRef = useRef<HTMLCanvasElement | null>(null);
  const latestFileRef = useRef(0);
  const dragRef = useRef({
    active: false,
    startX: 0,
    startY: 0,
    originX: 0,
    originY: 0,
    pointerId: null as number | null,
  });

  const [imageUrl, setImageUrl] = useState("");
  const [fileName, setFileName] = useState("");
  const [selectedSizeId, setSelectedSizeId] = useState("india");
  const [zoom, setZoom] = useState(1);
  const [previewWidth, setPreviewWidth] = useState(PREVIEW_WIDTH);
  // Offset from the centre, as a fraction of the preview width at 1× zoom.
  // This keeps the same spot in view when the zoom or screen size changes.
  const [position, setPosition] = useState({ x: 0, y: 0 });
  const [imageLoaded, setImageLoaded] = useState(false);
  const [error, setError] = useState("");
  const [compressionOption, setCompressionOption] = useState<CompressionOption>("best");
  const [isPreparingDownload, setIsPreparingDownload] = useState(false);
  const [border, setBorder] = useState<BorderOption>("none");
  const [brightness, setBrightness] = useState(0);
  const [contrast, setContrast] = useState(0);
  const [saturation, setSaturation] = useState(0);
  const [sharpness, setSharpness] = useState(0);

  const selectedSize =
    PHOTO_SIZES.find((size) => size.id === selectedSizeId) ??
    PHOTO_SIZES[0];

  const previewAspectRatio = selectedSize.widthPx / selectedSize.heightPx;

  const previewHeight = previewWidth / previewAspectRatio;

  useEffect(() => {
    const updatePreviewWidth = () => {
      // Keep the desktop size, but make the crop fit comfortably inside
      // narrow mobile viewports with room for the surrounding card padding.
      const mobileWidth = window.innerWidth - 64;
      setPreviewWidth(Math.min(PREVIEW_WIDTH, Math.max(260, mobileWidth)));
    };

    updatePreviewWidth();
    window.addEventListener("resize", updatePreviewWidth);

    return () => window.removeEventListener("resize", updatePreviewWidth);
  }, []);

  useEffect(() => {
    return () => {
      if (imageUrl) {
        URL.revokeObjectURL(imageUrl);
      }
    };
  }, [imageUrl]);

  const resetPosition = () => {
    setZoom(1);
    setPosition({ x: 0, y: 0 });
  };

  const handleFileChange = async (
    event: ChangeEvent<HTMLInputElement>
  ) => {
    const file = event.target.files?.[0];

    event.target.value = "";

    if (!file) return;

    const requestId = ++latestFileRef.current;
    const nextUrl = URL.createObjectURL(file);

    // Check that the browser can open the photo before replacing the current one.
    try {
      const probe = new Image();
      probe.src = nextUrl;
      await probe.decode();
    } catch {
      URL.revokeObjectURL(nextUrl);

      if (requestId === latestFileRef.current) {
        setError(
          "This photo could not be opened. Please choose a JPG or PNG photo. iPhone HEIC photos need to be saved as JPG first."
        );
      }

      return;
    }

    if (requestId !== latestFileRef.current) {
      URL.revokeObjectURL(nextUrl);
      return;
    }

    setImageUrl(nextUrl);
    setFileName(file.name);
    setImageLoaded(false);
    setError("");
    resetPosition();
    resetAdjustments();
  };

  const getCoverScale = () => {
    const image = imageRef.current;

    if (!image || !image.naturalWidth || !image.naturalHeight) {
      return 1;
    }

    return Math.max(
      previewWidth / image.naturalWidth,
      previewHeight / image.naturalHeight
    );
  };

  const resetAdjustments = () => {
    setBrightness(0);
    setContrast(0);
    setSaturation(0);
    setSharpness(0);
  };

  const applyPixelAdjustments = (
    context: CanvasRenderingContext2D,
    width: number,
    height: number
  ) => {
    if (
      brightness === 0 &&
      contrast === 0 &&
      saturation === 0 &&
      sharpness === 0
    ) {
      return;
    }

    const imageData = context.getImageData(0, 0, width, height);
    const pixels = imageData.data;

    const brightnessAmount = brightness * 2.55;
    const contrastFactor =
      (259 * (contrast + 255)) /
      (255 * (259 - contrast));

    const saturationFactor = 1 + saturation / 100;

    for (let i = 0; i < pixels.length; i += 4) {
      let r = pixels[i];
      let g = pixels[i + 1];
      let b = pixels[i + 2];

      // Brightness + contrast.
      r = contrastFactor * (r - 128) + 128 + brightnessAmount;
      g = contrastFactor * (g - 128) + 128 + brightnessAmount;
      b = contrastFactor * (b - 128) + 128 + brightnessAmount;

      // Saturation.
      const gray = 0.299 * r + 0.587 * g + 0.114 * b;

      r = gray + (r - gray) * saturationFactor;
      g = gray + (g - gray) * saturationFactor;
      b = gray + (b - gray) * saturationFactor;

      pixels[i] = Math.max(0, Math.min(255, r));
      pixels[i + 1] = Math.max(0, Math.min(255, g));
      pixels[i + 2] = Math.max(0, Math.min(255, b));
    }

    /*
     * Unsharp-mask style sharpening.
     *
     * We compare each pixel with a small 3x3 neighborhood and push
     * the pixel away from the local average. This produces a visible
     * edge enhancement while keeping the effect controlled enough
     * for passport photos.
     */
    if (sharpness > 0) {
      const source = new Uint8ClampedArray(pixels);
      const amount = sharpness / 100;

      for (let y = 1; y < height - 1; y++) {
        for (let x = 1; x < width - 1; x++) {
          const index = (y * width + x) * 4;

          for (let channel = 0; channel < 3; channel++) {
            const center = source[index + channel];

            const north =
              source[((y - 1) * width + x) * 4 + channel];
            const south =
              source[((y + 1) * width + x) * 4 + channel];
            const west =
              source[(y * width + (x - 1)) * 4 + channel];
            const east =
              source[(y * width + (x + 1)) * 4 + channel];

            const northWest =
              source[((y - 1) * width + (x - 1)) * 4 + channel];
            const northEast =
              source[((y - 1) * width + (x + 1)) * 4 + channel];
            const southWest =
              source[((y + 1) * width + (x - 1)) * 4 + channel];
            const southEast =
              source[((y + 1) * width + (x + 1)) * 4 + channel];

            const neighborhoodAverage =
              (north +
                south +
                west +
                east +
                northWest +
                northEast +
                southWest +
                southEast) /
              8;

            const detail = center - neighborhoodAverage;

            const sharpened =
              center + detail * amount * 3;

            pixels[index + channel] = Math.max(
              0,
              Math.min(255, sharpened)
            );
          }
        }
      }
    }

    context.putImageData(imageData, 0, 0);
  };

  const getDrawValues = () => {
    const image = imageRef.current;

    if (!image) return null;

    const coverScale = getCoverScale();
    const scale = coverScale * zoom;

    const drawWidth = image.naturalWidth * scale;
    const drawHeight = image.naturalHeight * scale;

    // Never let the photo move far enough to leave an empty gap.
    const maxX = Math.max(0, (drawWidth - previewWidth) / 2);
    const maxY = Math.max(0, (drawHeight - previewHeight) / 2);
    const unit = previewWidth * zoom;
    const offsetX = Math.max(-maxX, Math.min(maxX, position.x * unit));
    const offsetY = Math.max(-maxY, Math.min(maxY, position.y * unit));

    return {
      drawWidth,
      drawHeight,
      maxX,
      maxY,
      offsetX,
      offsetY,
      x: (previewWidth - drawWidth) / 2 + offsetX,
      y: (previewHeight - drawHeight) / 2 + offsetY,
    };
  };

  // The preview and the download share this, so they always match.
  const renderCrop = (canvas: HTMLCanvasElement) => {
    const image = imageRef.current;
    const values = getDrawValues();
    const context = canvas.getContext("2d");

    if (!image || !values || !context) return false;

    const { widthPx, heightPx } = selectedSize;

    canvas.width = widthPx;
    canvas.height = heightPx;

    const scaleX = widthPx / previewWidth;
    const scaleY = heightPx / previewHeight;

    context.imageSmoothingQuality = "high";
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, widthPx, heightPx);
    context.drawImage(
      image,
      values.x * scaleX,
      values.y * scaleY,
      values.drawWidth * scaleX,
      values.drawHeight * scaleY
    );

    applyPixelAdjustments(context, widthPx, heightPx);
    drawBorder(context, widthPx, heightPx, border);

    return true;
  };

  const redrawPreview = () => {
    const canvas = previewCanvasRef.current;

    if (!canvas || !imageLoaded || !renderCrop(canvas)) return;

    if (sheetPreviewRef.current) {
      drawSheet(
        sheetPreviewRef.current,
        canvas,
        selectedSize,
        border,
        1 / 3
      );
    }
  };

  useEffect(() => {
    redrawPreview();
  }, [
    imageLoaded,
    zoom,
    position.x,
    position.y,
    selectedSizeId,
    previewHeight,
    previewWidth,
    brightness,
    contrast,
    saturation,
    sharpness,
    border,
  ]);

  const handleImageLoad = () => {
    setImageLoaded(true);
  };

  const startDragging = (
    event: ReactPointerEvent<HTMLDivElement>
  ) => {
    const values = getDrawValues();

    if (!imageLoaded || !values) return;

    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);

    dragRef.current = {
      active: true,
      startX: event.clientX,
      startY: event.clientY,
      originX: values.offsetX,
      originY: values.offsetY,
      pointerId: event.pointerId,
    };
  };

  const handleDragging = (
    event: ReactPointerEvent<HTMLDivElement>
  ) => {
    if (
      !dragRef.current.active ||
      dragRef.current.pointerId !== event.pointerId
    ) {
      return;
    }

    event.preventDefault();

    const nextX =
      dragRef.current.originX +
      event.clientX -
      dragRef.current.startX;

    const nextY =
      dragRef.current.originY +
      event.clientY -
      dragRef.current.startY;

    const values = getDrawValues();

    if (!values) return;

    const unit = previewWidth * zoom;

    setPosition({
      x: Math.max(-values.maxX, Math.min(values.maxX, nextX)) / unit,
      y: Math.max(-values.maxY, Math.min(values.maxY, nextY)) / unit,
    });
  };

  const stopDragging = (event?: ReactPointerEvent<HTMLDivElement>) => {
    if (event && dragRef.current.pointerId !== event.pointerId) return;

    if (event?.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }

    dragRef.current.active = false;
    dragRef.current.pointerId = null;
  };

  const canvasToJpeg = (
    canvas: HTMLCanvasElement,
    quality: number
  ): Promise<Blob> =>
    new Promise((resolve, reject) => {
      canvas.toBlob(
        (blob) =>
          blob
            ? resolve(blob)
            : reject(new Error("Unable to create the JPEG photo.")),
        "image/jpeg",
        quality
      );
    });

  const getCompressionTarget = () => {
    if (compressionOption === "500") return 500 * 1024;
    if (compressionOption === "200") return 200 * 1024;
    if (compressionOption === "100") return 100 * 1024;

    return null;
  };

  const createCompressedPhoto = async (): Promise<Blob> => {
    const canvas = document.createElement("canvas");

    if (!renderCrop(canvas)) {
      throw new Error("Unable to prepare the photo crop.");
    }

    const targetBytes = getCompressionTarget();

    if (!targetBytes) {
      return canvasToJpeg(canvas, 0.92);
    }

    /*
     * Binary-search JPEG quality so the requested target size
     * is actually verified rather than guessed.
     */
    let low = 0.05;
    let high = 0.95;
    let bestUnderTarget: Blob | null = null;

    for (let attempt = 0; attempt < 9; attempt++) {
      const quality = (low + high) / 2;

      const blob = await canvasToJpeg(canvas, quality);

      if (blob.size <= targetBytes) {
        bestUnderTarget = blob;
        low = quality;
      } else {
        high = quality;
      }
    }

    if (bestUnderTarget) {
      return bestUnderTarget;
    }

    /*
     * If even very low quality cannot meet the requested target,
     * return the smallest practical JPEG we can create and report
     * the actual result to the user.
     */
    return canvasToJpeg(canvas, 0.05);
  };

  const saveBlob = (blob: Blob, suffix: string) => {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    const baseName =
      fileName
        .replace(/\.[^/.]+$/, "")
        .replace(/[<>:"/\\|?*]+/g, "_")
        .trim() || "passport-photo";

    link.href = url;
    link.download = `${baseName}-${suffix}.jpg`;

    document.body.appendChild(link);
    link.click();
    link.remove();

    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const downloadSheet = async () => {
    if (!imageLoaded) {
      setError("Please upload a photo first.");
      return;
    }

    setIsPreparingDownload(true);
    setError("");

    try {
      const photo = document.createElement("canvas");
      const sheet = document.createElement("canvas");

      if (
        !renderCrop(photo) ||
        !drawSheet(sheet, photo, selectedSize, border)
      ) {
        throw new Error("Unable to prepare the print sheet.");
      }

      saveBlob(
        await withPrintDpi(await canvasToJpeg(sheet, 0.95)),
        "passport-4x6-sheet"
      );
    } catch (err) {
      console.error("Print sheet export failed:", err);

      setError(
        err instanceof Error
          ? err.message
          : "Unable to create the print sheet."
      );
    } finally {
      setIsPreparingDownload(false);
    }
  };

  const downloadPhoto = async () => {
    if (!imageLoaded) {
      setError("Please upload a photo first.");
      return;
    }

    setIsPreparingDownload(true);
    setError("");

    try {
      const blob = await withPrintDpi(await createCompressedPhoto());

      const targetBytes = getCompressionTarget();

      if (targetBytes && blob.size > targetBytes) {
        const targetLabel =
          compressionOption === "500"
            ? "500 KB"
            : compressionOption === "200"
              ? "200 KB"
              : "100 KB";

        setError(
          `The smallest practical JPEG is ${(
            blob.size / 1024
          ).toFixed(
            0
          )} KB, so the ${targetLabel} target could not be reached without excessive quality loss.`
        );
      }

      saveBlob(blob, "passport");
    } catch (err) {
      console.error("Passport photo export failed:", err);

      setError(
        err instanceof Error
          ? err.message
          : "Unable to create the passport photo."
      );
    } finally {
      setIsPreparingDownload(false);
    }
  };

  return (
    <main className="min-h-screen overflow-x-hidden bg-zinc-50 px-3 py-6 sm:px-6 sm:py-10">
      <div className="mx-auto max-w-6xl">
        {/* Header */}
        <div className="text-center">
          <p className="text-sm font-semibold uppercase tracking-wider text-blue-600">
            MakeUdocs
          </p>

          <h1 className="mt-2 text-3xl font-bold tracking-tight text-zinc-900 sm:text-4xl">
            Passport Photo Maker
          </h1>

          <p className="mx-auto mt-4 max-w-2xl text-zinc-600">
            Crop your photo to passport size, add a white border and
            download it for printing or online forms.
          </p>
        </div>

        {/* Upload */}
        {!imageUrl && (
          <section className="mt-10 rounded-3xl border border-zinc-200 bg-white p-8 shadow-sm">
            <label
              htmlFor="passport-photo-file"
              className="mx-auto flex max-w-xl cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-zinc-300 px-6 py-12 text-center transition hover:border-blue-400 hover:bg-blue-50"
            >
              <div className="text-5xl">📷</div>

              <h2 className="mt-4 text-lg font-semibold text-zinc-900">
                Upload your photo
              </h2>

              <p className="mt-2 text-sm text-zinc-500">
                JPG, JPEG, or PNG
              </p>

              <span className="mt-6 rounded-xl bg-blue-600 px-6 py-3 font-semibold text-white">
                Choose Photo
              </span>

              <input
                id="passport-photo-file"
                type="file"
                accept="image/jpeg,image/png,.jpg,.jpeg,.png"
                onChange={handleFileChange}
                className="hidden"
              />
            </label>
          </section>
        )}

        {/* Editor */}
        {imageUrl && (
          <section className="mt-8 rounded-3xl border border-zinc-200 bg-white p-3 shadow-sm sm:mt-10 sm:p-8">
            <div className="grid gap-10 lg:grid-cols-[1fr_380px]">
              {/* Crop editor */}
              <div>
                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                  <div>
                    <h2 className="text-lg font-bold text-zinc-900 sm:text-xl">
                      Position your photo
                    </h2>

                    <p className="mt-1 text-sm text-zinc-500">
                      Drag the image and use the zoom control to
                      position yourself inside the crop.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={resetPosition}
                    className="w-full rounded-lg border border-zinc-300 px-4 py-3 text-sm font-semibold text-zinc-700 transition hover:border-blue-400 hover:bg-blue-50 hover:text-blue-600 sm:w-auto sm:py-2"
                  >
                    Reset
                  </button>
                </div>

                <div className="mt-6 flex w-full justify-center overflow-hidden rounded-2xl bg-zinc-100 p-2 sm:overflow-auto sm:p-6">
                  <div
                    className="relative max-w-full cursor-grab select-none active:cursor-grabbing overflow-hidden bg-white shadow-lg"
                    style={{
                      width: previewWidth,
                      height: previewHeight,
                      touchAction: "none",
                    }}
                    onPointerDown={startDragging}
                    onPointerMove={handleDragging}
                    onPointerUp={stopDragging}
                    onPointerCancel={stopDragging}
                  >
                    <img
                      ref={imageRef}
                      src={imageUrl}
                      alt="Uploaded passport photo"
                      onLoad={handleImageLoad}
                      className="hidden"
                    />

                    <canvas
                      ref={previewCanvasRef}
                      className="pointer-events-none absolute inset-0 h-full w-full"
                    />

                    {/* Crop guide */}
                    <div className="pointer-events-none absolute inset-0 border-2 border-white/80 shadow-[inset_0_0_0_1px_rgba(0,0,0,0.2)]" />

                    <div className="pointer-events-none absolute inset-x-5 top-1/2 h-px bg-white/70 shadow-[0_0_2px_rgba(0,0,0,0.7)]" />
                    <div className="pointer-events-none absolute inset-y-5 left-1/2 w-px bg-white/70 shadow-[0_0_2px_rgba(0,0,0,0.7)]" />
                  </div>
                </div>
              </div>

              {/* Controls */}
              <div>
                <h2 className="text-lg font-bold text-zinc-900 sm:text-xl">
                  Photo settings
                </h2>

                <div className="mt-6">
                  <p className="text-sm font-semibold text-zinc-700">
                    Photo size
                  </p>

                  <div className="mt-3 space-y-3">
                    {PHOTO_SIZES.map((size) => (
                      <button
                        key={size.id}
                        type="button"
                        onClick={() => {
                          setSelectedSizeId(size.id);
                          setPosition({ x: 0, y: 0 });
                        }}
                        className={`w-full rounded-2xl border p-4 text-left transition ${
                          selectedSizeId === size.id
                            ? "border-blue-500 bg-blue-50 ring-2 ring-blue-100"
                            : "border-zinc-200 bg-white hover:border-blue-300 hover:bg-zinc-50"
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <div>
                            <p className="font-bold text-zinc-900">
                              {size.label}
                            </p>

                            <p className="mt-1 text-sm text-zinc-500">
                              {size.widthMm} × {size.heightMm} mm
                            </p>
                          </div>

                          <span
                            className={`h-4 w-4 rounded-full border-2 ${
                              selectedSizeId === size.id
                                ? "border-blue-600 bg-blue-600"
                                : "border-zinc-300"
                            }`}
                          />
                        </div>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="mt-7">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-semibold text-zinc-700">
                      Zoom
                    </p>

                    <span className="text-sm font-medium text-zinc-500">
                      {zoom.toFixed(2)}×
                    </span>
                  </div>

                  <input
                    type="range"
                    min="1"
                    max={MAX_ZOOM}
                    step="0.01"
                    value={zoom}
                    onChange={(event) =>
                      setZoom(Number(event.target.value))
                    }
                    className="mt-4 w-full accent-blue-600"
                  />

                  <div className="mt-1 flex justify-between text-xs text-zinc-400">
                    <span>1×</span>
                    <span>{MAX_ZOOM}×</span>
                  </div>
                </div>

                <div className="mt-7">
                  <p className="text-sm font-semibold text-zinc-700">
                    Photo border
                  </p>

                  <div className="mt-3 grid grid-cols-3 gap-2">
                    {BORDER_OPTIONS.map((option) => (
                      <button
                        key={option.id}
                        type="button"
                        onClick={() => setBorder(option.id)}
                        aria-pressed={border === option.id}
                        disabled={isPreparingDownload}
                        className={`flex flex-col items-center gap-2 rounded-2xl border px-2 py-3 text-xs font-semibold text-zinc-900 transition ${
                          border === option.id
                            ? "border-blue-500 bg-blue-50 ring-2 ring-blue-100"
                            : "border-zinc-200 bg-white hover:border-blue-300 hover:bg-zinc-50"
                        }`}
                      >
                        <span
                          aria-hidden="true"
                          className={`h-11 w-9 ${option.swatch}`}
                        />
                        {option.label}
                      </button>
                    ))}
                  </div>

                  <p className="mt-2 text-xs leading-5 text-zinc-500">
                    A border is for printed photos. For online
                    applications, choose No border unless the form
                    asks for one.
                  </p>
                </div>

                <div className="mt-7">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-semibold text-zinc-700">
                      Edit photo
                    </p>

                    <button
                      type="button"
                      onClick={resetAdjustments}
                      disabled={isPreparingDownload}
                      className="text-xs font-semibold text-blue-600 hover:text-blue-700 disabled:opacity-50"
                    >
                      Reset adjustments
                    </button>
                  </div>

                  <div className="mt-4 space-y-5 rounded-2xl bg-zinc-50 p-5">
                    <AdjustmentSlider
                      label="Brightness"
                      value={brightness}
                      min={-100}
                      max={100}
                      onChange={setBrightness}
                    />

                    <AdjustmentSlider
                      label="Contrast"
                      value={contrast}
                      min={-100}
                      max={100}
                      onChange={setContrast}
                    />

                    <AdjustmentSlider
                      label="Saturation"
                      value={saturation}
                      min={-100}
                      max={100}
                      onChange={setSaturation}
                    />

                    <AdjustmentSlider
                      label="Sharpness"
                      value={sharpness}
                      min={0}
                      max={100}
                      onChange={setSharpness}
                    />

                    <p className="text-xs leading-5 text-zinc-500">
                      Higher values enhance edges and fine details.
                      For passport photos, moderate sharpness is
                      usually best.
                    </p>
                  </div>
                </div>

                <div className="mt-7">
                  <p className="text-sm font-semibold text-zinc-700">
                    File size
                  </p>

                  <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
                    {(
                      [
                        ["best", "Best quality", "No target size"],
                        ["500", "Under 500 KB", "Good quality"],
                        ["200", "Under 200 KB", "Smaller file"],
                        ["100", "Under 100 KB", "Smallest file"],
                      ] as [
                        CompressionOption,
                        string,
                        string
                      ][]
                    ).map(([value, label, description]) => (
                      <button
                        key={value}
                        type="button"
                        onClick={() => setCompressionOption(value)}
                        disabled={isPreparingDownload}
                        className={`rounded-2xl border p-4 text-left transition ${
                          compressionOption === value
                            ? "border-blue-500 bg-blue-50 ring-2 ring-blue-100"
                            : "border-zinc-200 bg-white hover:border-blue-300 hover:bg-zinc-50"
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-zinc-900">
                            {label}
                          </span>

                          <span
                            className={`h-4 w-4 rounded-full border-2 ${
                              compressionOption === value
                                ? "border-blue-600 bg-blue-600"
                                : "border-zinc-300"
                            }`}
                          />
                        </div>

                        <p className="mt-1 text-xs text-zinc-500">
                          {description}
                        </p>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="mt-7 rounded-2xl bg-zinc-50 p-4">
                  <p className="text-sm font-semibold text-zinc-800">
                    Selected format
                  </p>

                  <p className="mt-1 text-sm text-zinc-500">
                    {selectedSize.widthMm} × {selectedSize.heightMm} mm
                    · {selectedSize.widthPx} × {selectedSize.heightPx} px · JPEG
                  </p>
                </div>

                <button
                  type="button"
                  onClick={downloadPhoto}
                  disabled={isPreparingDownload}
                  className="mt-7 w-full rounded-xl bg-blue-600 px-6 py-4 font-semibold text-white shadow-lg transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-zinc-400"
                >
                  {isPreparingDownload
                    ? "Preparing Photo..."
                    : "Download Passport Photo"}
                </button>

                <div className="mt-6 rounded-2xl border border-zinc-200 p-4">
                  <p className="text-sm font-semibold text-zinc-800">
                    Print sheet
                  </p>

                  <p className="mt-1 text-sm text-zinc-500">
                    {getSheetLayout(selectedSize).length} photos on one
                    4 × 6 inch sheet
                  </p>

                  <canvas
                    ref={sheetPreviewRef}
                    role="img"
                    aria-label="Preview of the print sheet"
                    className="mt-3 aspect-[3/2] w-full border border-zinc-200 bg-white"
                  />

                  <button
                    type="button"
                    onClick={downloadSheet}
                    disabled={isPreparingDownload}
                    className="mt-4 w-full rounded-xl border border-blue-600 bg-white px-6 py-3 font-semibold text-blue-600 transition hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    Download 4 × 6 Print Sheet
                  </button>

                  <p className="mt-3 text-xs leading-5 text-zinc-500">
                    Print on 4 × 6 inch photo paper at actual size
                    (100%). “Fit to page” or borderless printing can
                    change the photo size. The file size limit applies
                    to the single photo only.
                  </p>
                </div>

                <label
                  htmlFor="replace-passport-photo"
                  className="mt-3 block cursor-pointer rounded-xl border border-zinc-300 bg-white px-6 py-4 text-center font-semibold text-zinc-800 transition hover:border-blue-400 hover:bg-blue-50"
                >
                  Choose Another Photo

                  <input
                    id="replace-passport-photo"
                    type="file"
                    accept="image/jpeg,image/png,.jpg,.jpeg,.png"
                    onChange={handleFileChange}
                    className="hidden"
                  />
                </label>
              </div>
            </div>
          </section>
        )}

        {error && (
          <div className="mt-8 rounded-xl border border-red-200 bg-red-50 p-4 text-center text-sm text-red-700">
            {error}
          </div>
        )}

        {/* Privacy */}
        <section className="mt-8 rounded-3xl border border-blue-100 bg-blue-50 p-5 text-center sm:p-8">
          <div className="text-3xl">🔒</div>

          <h3 className="mt-4 text-xl font-bold text-zinc-900">
            Your photo stays in your browser
          </h3>

          <p className="mx-auto mt-2 max-w-2xl text-sm leading-6 text-zinc-600">
            MakeUdocs processes your photo locally on your
            device. Your image does not need to be uploaded to
            a server.
          </p>
        </section>
      </div>
    </main>
  );
}