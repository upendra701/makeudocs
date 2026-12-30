import { availableTools } from "../data/tools";

const baseUrl = "https://makeudocs.com";

// Tool pages come from the registry, so new tools are listed automatically.
const routes = ["", "/tools", ...availableTools.map((tool) => tool.href), "/about", "/contact"];

export function GET() {
  const urls = routes
    .map(
      (route) => `
  <url>
    <loc>${baseUrl}${route}</loc>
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
