import type { Metadata } from "next";

const baseUrl = "https://makeudocs.com";

/** Picture shown when a page is shared in WhatsApp, Facebook and similar apps. */
export const shareImage = {
  url: `${baseUrl}/share.png`,
  width: 1200,
  height: 630,
  alt: "MakeUdocs: free PDF, photo and document tools",
};

/** Search and sharing metadata for a tool page, including its own canonical URL. */
export function createToolMetadata({ title, description, path }: { title: string; description: string; path: string }): Metadata {
  const url = `${baseUrl}${path}`;

  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: { type: "website", url, siteName: "MakeUdocs", title, description, images: [shareImage] },
    twitter: { card: "summary_large_image", title, description, images: [shareImage.url] },
  };
}
