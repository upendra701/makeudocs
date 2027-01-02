import { BreadcrumbStructuredData } from "../components/BreadcrumbStructuredData";
import ToolSeoContent from "../components/ToolSeoContent";
import { createToolMetadata } from "../lib/toolMetadata";

export const metadata = createToolMetadata({
  title: "Image to Text Converter (OCR) – Free Online",
  description: "Convert an image to text online for free. Copy the words from a photo, scan or card in English, Telugu or Hindi, right in your browser. No sign-up.",
  path: "/ocr",
});

export default function Layout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <>
      <BreadcrumbStructuredData items={[{ name: "MakeUdocs", url: "https://makeudocs.com/" }, { name: "Image to Text (OCR)", url: "https://makeudocs.com/ocr" }]} />
      {children}
      <div className="mx-auto max-w-5xl px-6 pb-12">
        <ToolSeoContent
          intro="This image to text converter uses OCR (optical character recognition). It reads the words in a photo or scanned image and turns them into text you can copy and edit. Use it for printed notes, letters, notices or screenshots so that you do not have to type them again."
          benefits={[
            "Read English, Telugu and English, or Hindi and English together.",
            "Cards and pages in photos are found, straightened and cleaned up first.",
            "Edit the result on the page before you save it.",
            "Copy the text or download it as a TXT file.",
            "See a confidence score for the result.",
            "No sign-up is needed.",
            "Your image is read in your browser.",
          ]}
          steps={[
            "Choose or drop a clear image of the text.",
            "Select the language used in the image.",
            "Click Extract Text and wait. Large images can take longer.",
            "Compare the text with the image, correct any mistakes, then copy it or download the TXT file.",
          ]}
          faq={[
            { question: "Which languages can it read?", answer: "You can choose English, Hindi or Telugu. Select the main language in the image for the best result." },
            { question: "Can it read a scanned PDF?", answer: "This tool accepts images, not PDF files. Use PDF to Images to save the pages as PNG, then open each image here." },
            { question: "How can I get better results?", answer: "Use a sharp, straight photo with even light. Crop out the background, avoid shadows and make sure the letters are large enough to read easily." },
            { question: "Can it read handwriting?", answer: "It is designed for printed text. Handwriting is usually read poorly." },
            { question: "Does it keep tables and formatting?", answer: "No. The result is plain text, so fonts, columns and tables are not kept." },
            { question: "Why does it need an internet connection?", answer: "The first time you use it, your browser downloads the text recognition engine and language data. Your image is not sent with that request." },
          ]}
          related={[
            { name: "PDF to Images", href: "/pdf-to-images" },
            { name: "PDF to Word", href: "/pdf-to-word" },
            { name: "Image Compressor", href: "/compress-image" },
            { name: "Image to PDF", href: "/image-to-pdf" },
          ]}
        />
      </div>
    </>
  );
}
