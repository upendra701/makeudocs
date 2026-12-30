import { BreadcrumbStructuredData } from "../components/BreadcrumbStructuredData";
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
    </>
  );
}
