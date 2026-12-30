import { BreadcrumbStructuredData } from "../components/BreadcrumbStructuredData";
import ToolSeoContent from "../components/ToolSeoContent";
import { createToolMetadata } from "../lib/toolMetadata";

export const metadata = createToolMetadata({
  title: "Split PDF Online – Extract PDF Pages Free",
  description: "Split a PDF online for free. Preview every page, pick the exact pages you need or enter page ranges, and download the result. Runs in your browser.",
  path: "/split-pdf",
});

export default function Layout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <>
      <BreadcrumbStructuredData items={[{ name: "MakeUdocs", url: "https://makeudocs.com/" }, { name: "Split PDF", url: "https://makeudocs.com/split-pdf" }]} />
      {children}
      <div className="mx-auto max-w-5xl px-6 pb-12">
        <ToolSeoContent
          intro="Split PDF lets you take pages out of a PDF without installing software. Pick pages from the previews to make one new PDF, or type page ranges to cut a long document into several files, such as separate chapters or certificates."
          benefits={[
            "See a preview of every page before you choose.",
            "Put the pages you select into one new PDF.",
            "Enter ranges to create several PDFs in one go.",
            "Text stays selectable and pages keep their quality.",
            "Your original PDF is not changed.",
            "The PDF is processed in your browser.",
          ]}
          steps={[
            "Choose a PDF and wait for the page previews.",
            "All pages start selected. Click pages to leave them out, or use Clear and pick only the ones you want.",
            "Click Split Selected Pages to download them as one PDF.",
            "To make several files, open “Advanced: split by page ranges” and enter ranges such as 1, 3-5, 8.",
          ]}
          faq={[
            { question: "How do I extract one page from a PDF?", answer: "Click Clear, select the page and click Split Selected Pages. You get a new PDF with only that page." },
            { question: "How do I delete pages from a PDF?", answer: "Leave the pages you do not want unselected. The new PDF will contain only the selected pages." },
            { question: "What does 1, 3-5, 8 create?", answer: "It creates three PDFs: one with page 1, one with pages 3 to 5, and one with page 8." },
            { question: "Why did I get only one of my files?", answer: "When you split into several files, your browser may ask for permission to download multiple files. Allow it and split again." },
            { question: "Can I put the pages in a different order?", answer: "Selected pages stay in their original order. To change the order, split them into separate files and join those files with Merge PDF." },
          ]}
          related={[
            { name: "Merge PDF", href: "/merge-pdf" },
            { name: "Rotate PDF", href: "/rotate-pdf" },
            { name: "Compress PDF", href: "/compress-pdf" },
            { name: "PDF to Word", href: "/pdf-to-word" },
          ]}
        />
      </div>
    </>
  );
}
