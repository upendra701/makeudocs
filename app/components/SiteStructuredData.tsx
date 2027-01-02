export function SiteStructuredData() {
  const structuredData = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebSite",
        "@id": "https://makeudocs.com/#website",
        name: "MakeUdocs",
        alternateName: "makeudocs.com",
        url: "https://makeudocs.com/",
        publisher: { "@id": "https://makeudocs.com/#organization" },
        creator: { "@id": "https://makeudocs.com/about#developer" },
      },
      {
        "@type": "Organization",
        "@id": "https://makeudocs.com/#organization",
        name: "MakeUdocs",
        url: "https://makeudocs.com/",
        founder: { "@id": "https://makeudocs.com/about#developer" },
      },
      {
        "@type": "Person",
        "@id": "https://makeudocs.com/about#developer",
        name: "Kumili Upendra",
        jobTitle: "Developer of MakeUdocs",
        description: "Designer and developer of MakeUdocs, and an Electronics and Communication Engineering graduate from Sarabhavaram.",
        url: "https://makeudocs.com/about",
        image: "https://makeudocs.com/kumili-upendra.jpg",
      },
    ],
  };

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{
        __html: JSON.stringify(structuredData),
      }}
    />
  );
}