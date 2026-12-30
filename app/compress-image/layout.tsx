import { BreadcrumbStructuredData } from "../components/BreadcrumbStructuredData";
import ToolSeoContent from "../components/ToolSeoContent";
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
      <div className="mx-auto max-w-5xl px-6 pb-12">
        <ToolSeoContent
          intro="Image Compressor makes JPG, PNG and WebP images smaller for online forms, email and websites. You control the format, the quality and the width, and you see the new file size after compression."
          benefits={[
            "Works with JPG, PNG and WebP images.",
            "Reduce the quality, the width or both.",
            "Proportions stay correct when you resize.",
            "Save as JPG, WebP or PNG.",
            "See how much smaller the new file is.",
            "Your image is not uploaded.",
          ]}
          steps={[
            "Choose or drop an image.",
            "Pick the output format. JPG is a good choice for photos.",
            "Lower the maximum width if the image is larger than you need, and adjust the quality.",
            "Click Compress & Download and check the new size.",
          ]}
          faq={[
            { question: "How do I reduce a photo to 100 KB or 200 KB?", answer: "Choose JPG, set the width to about 1000–1200 pixels and the quality to about 70%, then check the size shown after compression. Lower the width or quality if it is still too large. You cannot enter an exact target size." },
            { question: "Should I choose JPG, WebP or PNG?", answer: "Use JPG for photos and forms. WebP is often smaller and works well on websites, but some forms do not accept it. Use PNG for logos or images that need transparency." },
            { question: "Why is there no quality setting for PNG?", answer: "PNG does not lose image detail when it is saved, so there is no quality level to change. To make a PNG smaller, reduce its width or choose another format." },
            { question: "What happens to transparent areas?", answer: "They stay transparent in PNG and WebP. In JPG they become white." },
            { question: "Why did the file not get smaller?", answer: "The image may already be compressed. Try a lower quality or a smaller width." },
          ]}
          related={[
            { name: "PNG to JPG", href: "/png-to-jpg" },
            { name: "JPG to PNG", href: "/jpg-to-png" },
            { name: "Passport Photo Maker", href: "/passport-photo" },
            { name: "Image to PDF", href: "/image-to-pdf" },
          ]}
        />
      </div>
    </>
  );
}
