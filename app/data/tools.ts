export type ToolCategory = "PDF Tools" | "Convert" | "Image Tools" | "AI Tools" | "Business Tools";

export type Tool = {
  name: string;
  description: string;
  href: string;
  category: ToolCategory;
  /** Other words people search for. */
  keywords?: string;
  status?: "available" | "coming-soon";
  /** Date of the last real change to the page (YYYY-MM-DD), shown in the sitemap. */
  updated?: string;
};

export const tools: Tool[] = [
  { name: "Image to PDF", description: "Convert JPG, PNG and other images to PDF in your browser.", href: "/image-to-pdf", keywords: "jpg jpeg png photo picture scan assignment", category: "Convert", status: "available" },
  { name: "Word to PDF", description: "Convert DOCX documents to PDF.", href: "/word-to-pdf", keywords: "doc docx document", category: "Convert", status: "available" },
  { name: "PDF to Images", description: "Turn PDF pages into downloadable images.", href: "/pdf-to-images", keywords: "jpg jpeg png photo picture extract", category: "Convert", status: "available" },
  { name: "Compress PDF", description: "Reduce PDF file size while keeping useful quality.", href: "/compress-pdf", keywords: "reduce shrink smaller size kb mb", category: "PDF Tools", status: "available" },
  { name: "Merge PDF", description: "Combine multiple PDF files into one document.", href: "/merge-pdf", keywords: "combine join", category: "PDF Tools", status: "available" },
  { name: "Split PDF", description: "Split a PDF into separate files or selected page ranges.", href: "/split-pdf", keywords: "extract separate pages cut", category: "PDF Tools", status: "available" },
  { name: "Rotate PDF", description: "Rotate PDF pages and save a corrected document.", href: "/rotate-pdf", keywords: "turn sideways", category: "PDF Tools", status: "available" },
  { name: "Passport Photo Maker", description: "Create 35×45 mm or 2×2 inch passport-size photos, with an optional white border and 4×6 print sheet.", href: "/passport-photo", keywords: "size visa id print sheet 35x45 2x2 4x6 picture", category: "Image Tools", status: "available", updated: "2027-01-02" },
  { name: "PDF to Word", description: "Turn a PDF into a Word file with text, tables and pictures you can edit.", href: "/pdf-to-word", keywords: "doc docx edit", category: "Convert", status: "available" },
  { name: "PDF to Excel", description: "Extract useful PDF tables into Excel format.", href: "/pdf-to-excel", keywords: "xls xlsx table spreadsheet", category: "Convert", status: "available" },
  { name: "JPG to PNG", description: "Convert JPG images to PNG format with optional background removal and manual erase/restore tools.", href: "/jpg-to-png", keywords: "jpeg remove background transparent convert", category: "Image Tools", status: "available" },
  { name: "PNG to JPG", description: "Convert PNG images to JPG with background color and quality controls.", href: "/png-to-jpg", keywords: "jpeg convert", category: "Image Tools", status: "available" },
  { name: "Image Compressor", description: "Reduce image file size, resize images, and choose JPG, WebP, or PNG output.", href: "/compress-image", keywords: "reduce shrink smaller size kb photo jpg png resize", category: "Image Tools", status: "available" },
  { name: "Image to Text (OCR)", description: "Copy text out of photos and scans in English, Telugu or Hindi.", href: "/ocr", keywords: "photo picture scan read extract copy telugu hindi", category: "AI Tools", status: "available", updated: "2027-01-02" },
  { name: "PDF to PowerPoint", description: "Convert PDF content into presentation slides.", href: "/pdf-to-ppt", keywords: "pptx slides presentation", category: "Convert", status: "available" },
  { name: "Chat with PDF", description: "Ask questions and get answers from your documents.", href: "/chat-pdf", category: "AI Tools", status: "coming-soon" },
  { name: "AI PDF Summarizer", description: "Create clear summaries from long documents.", href: "/ai-pdf-summarizer", category: "AI Tools", status: "coming-soon" },
  { name: "Invoice Generator", description: "Create professional invoices and export them to PDF.", href: "/invoice-generator", category: "Business Tools", status: "coming-soon" },
  { name: "Quotation Generator", description: "Create simple business quotations and export them to PDF.", href: "/quotation-generator", category: "Business Tools", status: "coming-soon" },
];

export const availableTools = tools.filter((tool) => tool.status === "available");
export const comingSoonTools = tools.filter((tool) => tool.status === "coming-soon");

/** Header menus and home page sections. Only tools that are ready to use. */
export const menuGroups = {
  "PDF tools": ["Merge PDF", "Split PDF", "Compress PDF", "Rotate PDF"],
  Convert: ["Image to PDF", "Word to PDF", "PDF to Word", "PDF to Excel", "PDF to PowerPoint", "PDF to Images"],
  "Photos and images": ["Passport Photo Maker", "Image Compressor", "JPG to PNG", "PNG to JPG", "Image to Text (OCR)"],
};

/** Available tools that match every word, with name matches first. */
export function searchTools(query: string): Tool[] {
  const words = query.toLowerCase().split(/\s+/).filter((word) => word && word !== "to");

  if (words.length === 0) return [];

  return availableTools
    .map((tool) => {
      const name = tool.name.toLowerCase();
      const text = `${name} ${tool.keywords ?? ""}`;

      if (!words.every((word) => text.includes(word))) return { tool, score: -1 };

      // "pdf to word" and "word to pdf" use the same words, so reward the order.
      const inOrder = name.includes(query.trim().toLowerCase()) ? 10 : 0;
      const endsRight = name.endsWith(words[words.length - 1]) ? 2 : 0;
      const startsRight = name.startsWith(words[0]) ? 2 : 0;

      return { tool, score: inOrder + startsRight + endsRight + words.filter((word) => name.includes(word)).length };
    })
    .filter(({ score }) => score >= 0)
    .sort((a, b) => b.score - a.score)
    .map(({ tool }) => tool);
}
