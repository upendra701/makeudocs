import { BreadcrumbStructuredData } from "../components/BreadcrumbStructuredData";
import { createToolMetadata } from "../lib/toolMetadata";

export const metadata = createToolMetadata({
  title: "Image Compressor – Reduce JPG, PNG & WebP Size",
  description: "Compress JPG, PNG and WebP images online for free. Reduce file size, resize large photos and choose the output format without uploading anything.",
  path: "/compress-image",
});

export default function Layout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <>
      <BreadcrumbStructuredData items={[{ name: "MakeUdocs", url: "https://makeudocs.com/" }, { name: "Image Compressor", url: "https://makeudocs.com/compress-image" }]} />
      {children}
    </>
  );
}
