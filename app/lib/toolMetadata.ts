import type { Metadata } from "next";

const baseUrl = "https://makeudocs.com";

/** Search and sharing metadata for a tool page, including its own canonical URL. */
export function createToolMetadata({ title, description, path }: { title: string; description: string; path: string }): Metadata {
  const url = `${baseUrl}${path}`;

  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: { type: "website", url, siteName: "MakeUdocs", title, description },
    twitter: { card: "summary", title, description },
  };
}
