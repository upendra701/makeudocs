import { BreadcrumbStructuredData } from "../components/BreadcrumbStructuredData";
import ToolSeoContent from "../components/ToolSeoContent";
import { createToolMetadata } from "../lib/toolMetadata";

export const metadata = createToolMetadata({
  title: "PDF to Excel Converter – Extract PDF Tables",
  description: "Extract tables from a PDF into an Excel workbook online for free. Works best with selectable text and clear columns. Preview the rows before you export.",
  path: "/pdf-to-excel",
});

export default function Layout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <>
      <BreadcrumbStructuredData items={[{ name: "MakeUdocs", url: "https://makeudocs.com/" }, { name: "PDF to Excel", url: "https://makeudocs.com/pdf-to-excel" }]} />
      {children}
      <div className="mx-auto max-w-5xl px-6 pb-12">
        <ToolSeoContent
          intro="PDF to Excel reads the text in a PDF, finds rows and columns, and saves them as an Excel workbook. It suits price lists, marks lists, statements and other PDFs where the information is arranged in clear columns."
          benefits={[
            "Get a real .xlsx file with cells you can edit.",
            "Check the extracted rows before you download.",
            "Each PDF page with data gets its own sheet.",
            "Process PDFs with several pages at once.",
            "No sign-up is needed.",
            "Your PDF is read in your browser.",
          ]}
          steps={[
            "Choose or drop a PDF that contains a table.",
            "Click “Extract tables & preview” and wait for the pages to be read.",
            "Compare the preview with your PDF.",
            "Click Download Excel and open the workbook.",
          ]}
          faq={[
            { question: "Does it work with a scanned PDF?", answer: "No. A scan is a picture, so it has no text to read. You can save the page as an image with PDF to Images and use Image to Text (OCR) to get its text, but the table columns may need to be rebuilt." },
            { question: "Why are some lines missing?", answer: "The tool keeps lines that match the main table's columns. Titles, notes and lines with a different layout can be left out, so compare the preview with your PDF." },
            { question: "Why do my totals show 0 in Excel?", answer: "Values are saved as text. Select the cells and use Excel's Convert to Number option, or Text to Columns, before you add them up." },
            { question: "Are formulas and colours kept?", answer: "No. A PDF contains only the visible values, not the formulas behind them. Colours and borders are not copied either." },
            { question: "What gives the best result?", answer: "PDFs made directly from Excel, Word or billing software, with selectable text and evenly spaced columns, work best. Merged cells and several tables on one page are harder to read." },
          ]}
          related={[
            { name: "PDF to Word", href: "/pdf-to-word" },
            { name: "Image to Text (OCR)", href: "/ocr" },
            { name: "PDF to Images", href: "/pdf-to-images" },
            { name: "Split PDF", href: "/split-pdf" },
          ]}
        />
      </div>
    </>
  );
}
