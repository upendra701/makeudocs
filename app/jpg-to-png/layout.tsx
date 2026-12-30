import { BreadcrumbStructuredData } from "../components/BreadcrumbStructuredData";
import ToolSeoContent from "../components/ToolSeoContent";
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
      <div className="mx-auto max-w-5xl px-6 pb-12">
        <ToolSeoContent
          intro="JPG to PNG converts a photo or graphic to PNG and can make its background transparent. This is useful for logos, signatures and product photos that you want to place on a coloured page, slide or website."
          benefits={[
            "Convert JPG and JPEG images to PNG.",
            "Remove a plain background with one click.",
            "Clean up edges with the erase brush.",
            "Bring back lost parts with the restore brush.",
            "Undo mistakes or return to the original image.",
            "Your image stays on your device.",
          ]}
          steps={[
            "Choose or drop a JPG image.",
            "For a simple conversion, click Convert to PNG straight away.",
            "For a transparent background, click Remove Background, then tidy the result with the Erase and Restore brushes.",
            "Click Convert to PNG to download your image.",
          ]}
          faq={[
            { question: "Does converting JPG to PNG improve the quality?", answer: "No. PNG keeps the image as it is now, but it cannot bring back detail that was lost when the JPG was made. The PNG file is often larger." },
            { question: "Which backgrounds can be removed?", answer: "Plain, even backgrounds work best. The tool looks at the corners of the image and removes similar colours connected to them. Busy backgrounds need more work with the brush." },
            { question: "What does the tolerance setting do?", answer: "A higher value removes more shades of the background colour. If parts of your subject disappear, use Undo, lower the tolerance and try again." },
            { question: "Does the image keep its size?", answer: "Images up to 2400 pixels on the longest side keep their size. Larger images are reduced to 2400 pixels." },
            { question: "Can I make a transparent signature?", answer: "Yes. Photograph the signature on plain white paper in even light, remove the background and download the PNG." },
          ]}
          related={[
            { name: "PNG to JPG", href: "/png-to-jpg" },
            { name: "Image Compressor", href: "/compress-image" },
            { name: "Image to PDF", href: "/image-to-pdf" },
            { name: "Passport Photo Maker", href: "/passport-photo" },
          ]}
        />
      </div>
    </>
  );
}
