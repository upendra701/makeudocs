import { BreadcrumbStructuredData } from "../components/BreadcrumbStructuredData";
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
    </>
  );
}
