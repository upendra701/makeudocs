import { BreadcrumbStructuredData } from "../components/BreadcrumbStructuredData";
import { createToolMetadata } from "../lib/toolMetadata";

export const metadata = createToolMetadata({
  title: "PNG to JPG Converter – Free Online",
  description: "Convert PNG images to JPG online for free. Choose a background color for transparent areas and control the quality, all in your browser.",
  path: "/png-to-jpg",
});

export default function Layout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <>
      <BreadcrumbStructuredData items={[{ name: "MakeUdocs", url: "https://makeudocs.com/" }, { name: "PNG to JPG", url: "https://makeudocs.com/png-to-jpg" }]} />
      {children}
    </>
  );
}
