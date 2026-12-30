import { BreadcrumbStructuredData } from "../components/BreadcrumbStructuredData";
import { createToolMetadata } from "../lib/toolMetadata";

export const metadata = createToolMetadata({
  title: "OCR – Extract Text from Images Free",
  description: "Extract editable text from photos and scanned images online for free. Text recognition runs directly in your browser, with no sign-up.",
  path: "/ocr",
});

export default function Layout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <>
      <BreadcrumbStructuredData items={[{ name: "MakeUdocs", url: "https://makeudocs.com/" }, { name: "OCR", url: "https://makeudocs.com/ocr" }]} />
      {children}
    </>
  );
}
