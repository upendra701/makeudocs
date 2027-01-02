import { availableTools } from "../data/tools";

const baseUrl = "https://makeudocs.com";

// Tool pages come from the registry, so new tools are listed automatically.
const routes: { path: string; updated?: string }[] = [
  { path: "" },
  { path: "/tools" },
  ...availableTools.map((tool) => ({ path: tool.href, updated: tool.updated })),
  { path: "/about", updated: "2027-01-02" },
  { path: "/contact" },
  { path: "/report-issue" },
  { path: "/privacy" },
  { path: "/terms" },
];

export function GET() {
  const urls = routes
    .map(
      ({ path, updated }) => `
  <url>
    <loc>${baseUrl}${path}</loc>${updated ? `
    <lastmod>${updated}</lastmod>` : ""}
  </url>`
    )
    .join("");

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls}
</urlset>`;

  return new Response(xml, {
    headers: {
      "Content-Type": "application/xml",
    },
  });
}
