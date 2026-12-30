import { BreadcrumbStructuredData } from "../components/BreadcrumbStructuredData";
import ToolSeoContent from "../components/ToolSeoContent";
import { createToolMetadata } from "../lib/toolMetadata";

export const metadata = createToolMetadata({
  title: "PDF to Word Converter – Editable Text",
  description: "Convert PDF to Word online for free. Get a DOCX file with text, headings, lists, tables and pictures you can edit. Your PDF stays in your browser.",
  path: "/pdf-to-word",
});

export default function Layout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <>
      <BreadcrumbStructuredData items={[{ name: "MakeUdocs", url: "https://makeudocs.com/" }, { name: "PDF to Word", url: "https://makeudocs.com/pdf-to-word" }]} />
      {children}
      <div className="mx-auto max-w-5xl px-6 pb-12">
        <ToolSeoContent
          intro="MakeUdocs PDF to Word turns a PDF into a Word document you can edit. It rebuilds paragraphs, headings, lists, tables, columns and pictures from the PDF, directly in your browser."
          benefits={["Edit the text in Word instead of typing it again.", "Tables become real Word tables.", "Headings, lists, links, headers and page numbers are kept where they can be recognised.", "Choose “Exact look” when appearance matters more than editing.", "Your PDF is not uploaded to MakeUdocs.", "Download a DOCX file that opens in Microsoft Word."]}
          steps={["Select the PDF you want to edit.", "Choose “Editable text” or “Exact look”.", "Click Convert to Word and wait while the pages are read.", "Open the downloaded DOCX file and check the result."]}
          faq={[
            { question: "Can I edit the text after converting?", answer: "Yes. With “Editable text”, the text in the PDF becomes normal Word text that you can change, copy and format." },
            { question: "Does it work with scanned PDFs?", answer: "A scan is a photo of a page, so it usually has no text to edit. The tool tells you when this happens and adds those pages to Word as pictures." },
            { question: "Will the Word file look exactly like the PDF?", answer: "Simple letters, reports and résumés usually look very close. Complex designs can move a little, because Word arranges text differently from a PDF. Choose “Exact look” to keep the appearance, but then the text cannot be edited." },
            { question: "Can I convert a PDF with a password?", answer: "If the PDF needs a password to open, remove the password first and then convert it." },
            { question: "Is my PDF uploaded?", answer: "No. The conversion happens in your browser, and your PDF is not sent to MakeUdocs." },
          ]}
          related={[{ name: "Word to PDF", href: "/word-to-pdf" }, { name: "PDF to Excel", href: "/pdf-to-excel" }, { name: "Compress PDF", href: "/compress-pdf" }, { name: "Merge PDF", href: "/merge-pdf" }]}
        />
      </div>
    </>
  );
}
