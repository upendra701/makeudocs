type Tone = "red" | "blue" | "green" | "orange" | "violet";

const toneClasses: Record<Tone, string> = {
  red: "bg-red-50 text-red-600",
  blue: "bg-blue-50 text-blue-600",
  green: "bg-emerald-50 text-emerald-700",
  orange: "bg-orange-50 text-orange-600",
  violet: "bg-violet-50 text-violet-600",
};

// Colours follow the file type people know: PDF red, Word blue, Excel green,
// PowerPoint orange and pictures violet. Paths are drawn on a 24 × 24 grid.
const icons: Record<string, { tone: Tone; paths: string[] }> = {
  "/image-to-pdf": { tone: "red", paths: ["M4 5h16v14H4z", "m4 16 5-5 4 4 2-2 5 5", "M15.5 9h.01"] },
  "/word-to-pdf": { tone: "red", paths: ["M14 3H6v18h12V7z", "M14 3v4h4", "m8.5 12 1.5 5 2-4 2 4 1.5-5"] },
  "/pdf-to-images": { tone: "violet", paths: ["M8 8h12v12H8z", "M16 8V4H4v12h4", "m8 17 4-4 3 3 2-2 3 3"] },
  "/compress-pdf": { tone: "red", paths: ["M4 9h5V4", "M20 9h-5V4", "M4 15h5v5", "M20 15h-5v5"] },
  "/merge-pdf": { tone: "red", paths: ["M6 4v4l6 5 6-5V4", "M12 13v7", "m9 17 3 3 3-3"] },
  "/split-pdf": { tone: "red", paths: ["M9 6a3 3 0 1 1-6 0 3 3 0 0 1 6 0z", "M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0z", "M20 4 8.1 15.9", "M14.5 14.5 20 20", "M8.1 8.1 12 12"] },
  "/rotate-pdf": { tone: "red", paths: ["M20 11a8 8 0 1 0-2.3 6.3", "M20 5v6h-6"] },
  "/passport-photo": { tone: "violet", paths: ["M5 3h14v18H5z", "M15 9.5a3 3 0 1 1-6 0 3 3 0 0 1 6 0z", "M7.5 18c.5-2.5 2.2-4 4.5-4s4 1.5 4.5 4"] },
  "/pdf-to-word": { tone: "blue", paths: ["M12 3H5v18h14v-9", "M9 15v-3l8.5-8.5 3 3L12 15z"] },
  "/pdf-to-excel": { tone: "green", paths: ["M4 4h16v16H4z", "M4 9.5h16", "M4 15h16", "M10 4v16"] },
  "/pdf-to-ppt": { tone: "orange", paths: ["M3 4h18", "M5 4v11h14V4", "M12 15v5", "M9 20h6", "M9 11.5V10", "M12 11.5V7.5", "M15 11.5V9"] },
  "/jpg-to-png": { tone: "violet", paths: ["M4 8h15", "m15 4 4 4-4 4", "M20 16H5", "m9 12-4 4 4 4"] },
  "/png-to-jpg": { tone: "violet", paths: ["M20 8H5", "m9 4-4 4 4 4", "M4 16h15", "m15 12 4 4-4 4"] },
  "/compress-image": { tone: "violet", paths: ["M4 11h9v9H4z", "M20 4l-6 6", "M14 5v5h5", "M4 7V4h3", "M20 17v3h-3"] },
  "/ocr": { tone: "blue", paths: ["M4 8V4h4", "M16 4h4v4", "M20 16v4h-4", "M8 20H4v-4", "M8 9h8", "M12 9v7"] },
};

const fallback = { tone: "blue" as Tone, paths: ["M14 3H6v18h12V7z", "M14 3v4h4"] };

const boxSizes = { sm: "h-8 w-8 rounded-lg", md: "h-10 w-10 rounded-lg", lg: "h-16 w-16 rounded-2xl" };
const glyphSizes = { sm: "h-[18px] w-[18px]", md: "h-[22px] w-[22px]", lg: "h-8 w-8" };

/** Shown when a file is ready. */
export function DoneIcon() {
  return (
    <span aria-hidden="true" className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-emerald-600 text-white">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="h-6 w-6">
        <path d="m6 12.5 4 4 8-9" />
      </svg>
    </span>
  );
}

export function ToolIcon({ href, size = "md" }: { href: string; size?: "sm" | "md" | "lg" }) {
  const { tone, paths } = icons[href] ?? fallback;

  return (
    <span
      aria-hidden="true"
      className={`${size === "lg" ? "inline-flex" : "flex"} shrink-0 items-center justify-center ${toneClasses[tone]} ${boxSizes[size]}`}
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        className={glyphSizes[size]}
      >
        {paths.map((path) => (
          <path key={path} d={path} />
        ))}
      </svg>
    </span>
  );
}
