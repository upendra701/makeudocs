import { BreadcrumbStructuredData } from "../components/BreadcrumbStructuredData";
import { createToolMetadata } from "../lib/toolMetadata";

export const metadata = createToolMetadata({
  title: "JPG to PNG Converter – Transparent Background",
  description: "Convert JPG to PNG online for free. Remove the background, fine-tune it with erase and restore brushes, and download a transparent PNG.",
  path: "/jpg-to-png",
});

export default function Layout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <>
      <BreadcrumbStructuredData items={[{ name: "MakeUdocs", url: "https://makeudocs.com/" }, { name: "JPG to PNG", url: "https://makeudocs.com/jpg-to-png" }]} />
      {children}
    </>
  );
}
