import { BreadcrumbStructuredData } from "../components/BreadcrumbStructuredData";
import ToolSeoContent from "../components/ToolSeoContent";
import { createToolMetadata } from "../lib/toolMetadata";

export const metadata = createToolMetadata({
  title: "Rotate PDF Pages Online – Free",
  description: "Rotate PDF pages by 90°, 180° or 270° online for free. Preview each page, choose which ones to turn, and save the corrected PDF in your browser.",
  path: "/rotate-pdf",
});

export default function Layout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <>
      <BreadcrumbStructuredData items={[{ name: "MakeUdocs", url: "https://makeudocs.com/" }, { name: "Rotate PDF", url: "https://makeudocs.com/rotate-pdf" }]} />
      {children}
      <div className="mx-auto max-w-5xl px-6 pb-12">
        <ToolSeoContent
          intro="Rotate PDF fixes pages that are sideways or upside down, such as scans, phone photos saved as PDF, or landscape tables in a portrait report. You can turn every page or only the ones that need it, and the corrected direction is saved in the new PDF."
          benefits={[
            "See every page before you change anything.",
            "Turn only the pages you choose and leave the rest as they are.",
            "Rotate by 90°, 180° or 270° clockwise.",
            "See each selected page turn before you download.",
            "Text stays selectable, because pages are turned and not converted to pictures.",
            "Your original PDF is not changed.",
          ]}
          steps={[
            "Choose the PDF you want to fix and wait for the page previews.",
            "All pages start selected. Click a page to leave it out, or use Clear and pick only the pages you need.",
            "Choose 90°, 180° or 270° and check the preview.",
            "Click Rotate Selected Pages to download the new PDF.",
          ]}
          faq={[
            { question: "Can I rotate just one page of a PDF?", answer: "Yes. Click Clear, select the page you want, choose the rotation and download. The other pages stay the same." },
            { question: "Which option turns a page to the left?", answer: "Choose 270°. Rotation is clockwise, so 90° turns a page to the right, 180° turns it upside down and 270° turns it to the left." },
            { question: "Can I turn different pages in different directions?", answer: "Each download uses one rotation for all selected pages. To mix directions, rotate the first group, then open the downloaded PDF and rotate the second group." },
            { question: "Will rotating reduce the quality?", answer: "No. Only the direction of the page changes. Text and images are not compressed again." },
            { question: "Why does my PDF not open here?", answer: "The PDF may be damaged or protected with a password. Remove the password first and try again." },
          ]}
          related={[
            { name: "Split PDF", href: "/split-pdf" },
            { name: "Merge PDF", href: "/merge-pdf" },
            { name: "Compress PDF", href: "/compress-pdf" },
            { name: "PDF to Images", href: "/pdf-to-images" },
          ]}
        />
      </div>
    </>
  );
}
