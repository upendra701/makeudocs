import { BreadcrumbStructuredData } from "../components/BreadcrumbStructuredData";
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
    </>
  );
}
