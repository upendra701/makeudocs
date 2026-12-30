import { BreadcrumbStructuredData } from "../components/BreadcrumbStructuredData";
import ToolSeoContent from "../components/ToolSeoContent";
import { createToolMetadata } from "../lib/toolMetadata";

export const metadata = createToolMetadata({
  title: "PDF to PowerPoint Converter – Free Online",
  description: "Convert a PDF to PowerPoint online for free. Every PDF page becomes a slide that keeps its original look, processed in your browser.",
  path: "/pdf-to-ppt",
});

export default function Layout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <>
      <BreadcrumbStructuredData items={[{ name: "MakeUdocs", url: "https://makeudocs.com/" }, { name: "PDF to PowerPoint", url: "https://makeudocs.com/pdf-to-ppt" }]} />
      {children}
      <div className="mx-auto max-w-5xl px-6 pb-12">
        <ToolSeoContent
          intro="PDF to PowerPoint places every page of a PDF on its own slide, so you can present a document without opening a PDF viewer. Pages are added as pictures. This keeps fonts, charts and layout as they were, but the text on the slides cannot be edited."
          benefits={[
            "Each PDF page becomes one slide.",
            "Fonts, charts and tables look the same as in the PDF.",
            "Pages keep their proportions and are never stretched.",
            "Add your own titles, notes and animations in PowerPoint.",
            "Download a normal .pptx file.",
            "Your PDF is converted in your browser.",
          ]}
          steps={[
            "Choose or drop your PDF.",
            "Click Convert to PowerPoint.",
            "Wait while each page is added to a slide.",
            "Open the downloaded .pptx file and present or add to it.",
          ]}
          faq={[
            { question: "Can I edit the text on the slides?", answer: "No. Each page is a picture. You can add new text boxes on top, but not change the original words. If you need editable text, use PDF to Word and copy the text into your slides." },
            { question: "Why is there empty space at the sides?", answer: "Slides are widescreen (16:9). Portrait pages, such as A4, are centred at full height so that nothing is cut off or stretched." },
            { question: "Which PDFs work best?", answer: "PDFs in landscape, such as presentations saved as PDF, fill the slide best. Pages with a lot of small text can be hard to read on a screen." },
            { question: "Can I convert only some pages?", answer: "Use Split PDF first to keep the pages you need, then convert the smaller PDF." },
            { question: "Can I open the file in Google Slides?", answer: "The download is a standard .pptx file, which Google Slides and other presentation apps can usually open." },
          ]}
          related={[
            { name: "PDF to Word", href: "/pdf-to-word" },
            { name: "PDF to Images", href: "/pdf-to-images" },
            { name: "Split PDF", href: "/split-pdf" },
            { name: "Compress PDF", href: "/compress-pdf" },
          ]}
        />
      </div>
    </>
  );
}
