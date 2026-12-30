import { BreadcrumbStructuredData } from "../components/BreadcrumbStructuredData";
import { createToolMetadata } from "../lib/toolMetadata";

export const metadata = createToolMetadata({
  title: "PDF to Word Converter – Keep Page Layout",
  description: "Convert a PDF to a Word DOCX file online for free. Each page is placed in the document as an image, so the original appearance is kept.",
  path: "/pdf-to-word",
});

export default function Layout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <>
      <BreadcrumbStructuredData items={[{ name: "MakeUdocs", url: "https://makeudocs.com/" }, { name: "PDF to Word", url: "https://makeudocs.com/pdf-to-word" }]} />
      {children}
    </>
  );
}
