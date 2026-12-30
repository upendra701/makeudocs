import { BreadcrumbStructuredData } from "../components/BreadcrumbStructuredData";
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
    </>
  );
}
