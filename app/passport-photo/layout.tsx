import { BreadcrumbStructuredData } from "../components/BreadcrumbStructuredData";
import ToolSeoContent from "../components/ToolSeoContent";
import { createToolMetadata } from "../lib/toolMetadata";

export const metadata = createToolMetadata({
  title: "Passport Size Photo Maker – 35×45 mm & 2×2 Inch",
  description:
    "Make a passport size photo online for free. Crop to 35×45 mm or 2×2 inch, add a white border, and save a JPG under 100 KB or a 4×6 inch print sheet. No upload needed.",
  path: "/passport-photo",
});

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
          intro="Passport Photo Maker crops your photo to a common passport size and saves it as a JPG. You can position your face, adjust the light, add a white border like a printed passport photo, and choose a file size limit, which many online application forms ask for."
          benefits={[
            "Choose 35 × 45 mm or 2 × 2 inch (51 × 51 mm).",
            "Drag and zoom to position your face.",
            "Adjust brightness, contrast, saturation and sharpness.",
            "Add a white border or thin black line, like a printed passport photo.",
            "Save the photo under 500 KB, 200 KB or 100 KB.",
            "Save at 300 DPI, so the photo can print at its real size.",
            "Put 8 photos of 35 × 45 mm, or 2 photos of 2 × 2 inch, on one 4 × 6 inch print sheet.",
            "Your photo stays on your device.",
          ]}
          steps={[
            "Choose a clear JPG or PNG photo.",
            "Select the photo size your application asks for.",
            "Drag the photo and use the zoom to position your head and shoulders.",
            "Choose a border for a printed photo, or keep No border for an online form.",
            "Adjust the photo if needed and choose a file size.",
            "Click Download Passport Photo for one photo, or Download 4 × 6 Print Sheet for several copies to print.",
          ]}
          faq={[
            { question: "Will my photo be accepted?", answer: "This tool sets the size and crop only. It does not check official rules about the background, expression, glasses or head size. Check the current instructions of your passport or visa office before you apply." },
            { question: "Which size should I choose?", answer: "Use the size written in your application instructions. 35 × 45 mm is used in many countries, and 2 × 2 inch is used for United States passports and visas." },
            { question: "Should I add a white border to my passport photo?", answer: "A white border gives a printed photo the look of a studio passport print, and the thin grey line around it shows where to cut. For online applications, keep No border unless the form asks for one. The border is drawn inside the photo, so the final size stays the same." },
            { question: "Can it change my background to white?", answer: "No. Take the photo in front of a plain, light wall. For a simple background you can also try the JPG to PNG background remover, and then PNG to JPG with a white background." },
            { question: "How many pixels is the photo?", answer: "A 35 × 45 mm photo is 413 × 531 pixels, and a 2 × 2 inch photo is 600 × 600 pixels. If a form asks for other pixel dimensions, this tool may not match it." },
            { question: "How do I print it at the right size?", answer: "Download the 4 × 6 print sheet and print it on 4 × 6 inch photo paper at “actual size” or 100%. Turn off “fit to page” and borderless printing, because they can change the size. Measure one photo before you cut the rest: it should be 35 × 45 mm or 51 × 51 mm." },
            { question: "How many passport photos fit on a 4 × 6 inch sheet?", answer: "Eight photos of 35 × 45 mm, or two photos of 2 × 2 inch. The sheet leaves space around each photo so you can cut it out, and every photo keeps its exact size." },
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