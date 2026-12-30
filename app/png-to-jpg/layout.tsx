import { BreadcrumbStructuredData } from "../components/BreadcrumbStructuredData";
import ToolSeoContent from "../components/ToolSeoContent";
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
      <div className="mx-auto max-w-5xl px-6 pb-12">
        <ToolSeoContent
          intro="PNG to JPG turns PNG images into JPG files, which are accepted by most forms, websites and apps. For photos and detailed screenshots, a JPG is also usually much smaller than a PNG."
          benefits={[
            "Keep the original width and height.",
            "Choose the colour that replaces transparent areas.",
            "Set the JPG quality from 50% to 100%.",
            "See your image before you convert it.",
            "No sign-up is needed.",
            "Your image stays on your device.",
          ]}
          steps={[
            "Choose or drop a PNG image.",
            "If the image has transparent areas, pick a background colour. White is used by default.",
            "Adjust the JPG quality if you need a smaller file.",
            "Click Convert to JPG to download the image.",
          ]}
          faq={[
            { question: "What happens to a transparent background?", answer: "JPG does not support transparency, so transparent areas are filled with the colour you choose." },
            { question: "Which quality setting should I use?", answer: "The default of 92% suits most images. Around 75–85% gives a smaller file, and the difference is often hard to see in photos." },
            { question: "Why did my file get bigger?", answer: "Simple graphics with few colours, such as logos and icons, can be smaller as PNG. For these images, keep the PNG if you can." },
            { question: "Why does text in my screenshot look blurry?", answer: "JPG can leave soft marks around sharp edges and text. Use a higher quality, or keep the screenshot as PNG." },
            { question: "How do I get a JPG below a size limit?", answer: "Lower the quality first. If the file is still too large, use the Image Compressor to reduce the width as well." },
          ]}
          related={[
            { name: "JPG to PNG", href: "/jpg-to-png" },
            { name: "Image Compressor", href: "/compress-image" },
            { name: "Image to PDF", href: "/image-to-pdf" },
            { name: "PDF to Images", href: "/pdf-to-images" },
          ]}
        />
      </div>
    </>
  );
}
