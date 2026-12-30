import type { Metadata } from "next";
import { BreadcrumbStructuredData } from "../components/BreadcrumbStructuredData";
import ToolSeoContent from "../components/ToolSeoContent";

export const metadata: Metadata = {
  title: "Passport Photo Maker – Create Passport Size Photos Online",
  description:
    "Create passport-style photos online for free with MakeUdocs. Upload, crop, resize, adjust and compress your photo for common passport photo sizes directly in your browser.",
  alternates: {
    canonical: "https://makeudocs.com/passport-photo",
  },
  openGraph: {
    type: "website",
    url: "https://makeudocs.com/passport-photo",
    siteName: "MakeUdocs",
    title: "Passport Photo Maker – Create Passport Size Photos Online",
    description:
      "Create passport-style photos online for free. Crop, resize, adjust and compress your photo directly in your browser.",
  },
  twitter: {
    card: "summary",
    title: "Passport Photo Maker – Create Passport Size Photos Online",
    description:
      "Create passport-style photos online for free with MakeUdocs. Upload, crop, resize, adjust and compress your photo for common passport photo sizes directly in your browser.",
  },
};

export default function Layout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <>
      <BreadcrumbStructuredData
        items={[
          {
            name: "MakeUdocs",
            url: "https://makeudocs.com/",
          },
          {
            name: "Passport Photo Maker",
            url: "https://makeudocs.com/passport-photo",
          },
        ]}
      />

      {children}
      <div className="mx-auto max-w-5xl px-6 pb-12">
        <ToolSeoContent
          intro="Passport Photo Maker crops your photo to a common passport size and saves it as a JPG. You can position your face, adjust the light and choose a file size limit, which many online application forms ask for."
          benefits={[
            "Choose 35 × 45 mm or 2 × 2 inch (51 × 51 mm).",
            "Drag and zoom to position your face.",
            "Adjust brightness, contrast, saturation and sharpness.",
            "Save the photo under 500 KB, 200 KB or 100 KB.",
            "Get enough detail for printing at 300 DPI when your photo is large enough.",
            "Your photo stays on your device.",
          ]}
          steps={[
            "Choose a clear JPG or PNG photo.",
            "Select the photo size your application asks for.",
            "Drag the photo and use the zoom to position your head and shoulders.",
            "Adjust the photo if needed and choose a file size.",
            "Click Download Passport Photo to save the JPG.",
          ]}
          faq={[
            { question: "Will my photo be accepted?", answer: "This tool sets the size and crop only. It does not check official rules about the background, expression, glasses or head size. Check the current instructions of your passport or visa office before you apply." },
            { question: "Which size should I choose?", answer: "Use the size written in your application instructions. 35 × 45 mm is used in many countries, and 2 × 2 inch is used for United States passports and visas." },
            { question: "Can it change my background to white?", answer: "No. Take the photo in front of a plain, light wall. For a simple background you can also try the JPG to PNG background remover, and then PNG to JPG with a white background." },
            { question: "How many pixels is the photo?", answer: "A 35 × 45 mm photo is 413 × 531 pixels, and a 2 × 2 inch photo is 602 × 602 pixels. If a form asks for other pixel dimensions, this tool may not match it." },
            { question: "How do I print it at the right size?", answer: "The download is one photo, not a print sheet. Set the print size to 35 × 45 mm or 51 × 51 mm in your printing app, and turn off options such as “fit to page”." },
            { question: "How do I take a good photo?", answer: "Face the camera, use even light without shadows, keep your head straight and leave some space around your head and shoulders for cropping." },
          ]}
          related={[
            { name: "Image Compressor", href: "/compress-image" },
            { name: "JPG to PNG", href: "/jpg-to-png" },
            { name: "PNG to JPG", href: "/png-to-jpg" },
            { name: "Image to PDF", href: "/image-to-pdf" },
          ]}
        />
      </div>
    </>
  );
}