import type { Metadata } from "next";
import Link from "next/link";
import { HeroArt } from "./components/HeroArt";
import { SiteStructuredData } from "./components/SiteStructuredData";
import { ToolIcon } from "./components/ToolIcon";
import { ToolSearch } from "./components/ToolSearch";
import { menuGroups, tools } from "./data/tools";

export const metadata: Metadata = {
  title: "Free Online PDF & Document Tools",
  description:
    "Free online tools for Word to PDF, images to PDF, PDF merging and compression, PDF to images, and passport-size photos. No sign-up required.",
  alternates: { canonical: "https://makeudocs.com/" },
  openGraph: {
    type: "website",
    url: "https://makeudocs.com/",
    title: "Free Online PDF & Document Tools | MakeUdocs",
    description:
      "Convert, merge and compress PDFs, convert Word and images to PDF, extract PDF pages as images, and create passport-size photos online for free.",
    siteName: "MakeUdocs",
  },
  twitter: {
    card: "summary",
    title: "Free Online PDF & Document Tools | MakeUdocs",
    description: "Free browser-based tools for Word to PDF, Image to PDF, PDF tools and passport-size photos.",
  },
};

const jobs = [
  { title: "Turn assignment photos into one PDF", detail: "Add your page photos, put them in order and download.", href: "/image-to-pdf" },
  { title: "Make a PDF small enough to upload", detail: "Reduce the file size and keep the text readable.", href: "/compress-pdf" },
  { title: "Print passport photos at home", detail: "Crop to size and get a 4 × 6 inch sheet.", href: "/passport-photo" },
  { title: "Edit a PDF in Word", detail: "Get a Word file with text you can change.", href: "/pdf-to-word" },
];

const shortDescriptions: Record<string, string> = {
  "/image-to-pdf": "JPG and PNG photos into one PDF",
  "/word-to-pdf": "DOCX files into PDF",
  "/pdf-to-images": "Save each page as a picture",
  "/compress-pdf": "Reduce the file size",
  "/merge-pdf": "Join several PDFs into one",
  "/split-pdf": "Take out the pages you need",
  "/rotate-pdf": "Turn pages the right way up",
  "/passport-photo": "Crop, add a border and make a print sheet",
  "/pdf-to-word": "Get text you can edit",
  "/pdf-to-excel": "Move tables into a spreadsheet",
  "/pdf-to-ppt": "Turn each page into a slide",
  "/jpg-to-png": "Convert and remove backgrounds",
  "/png-to-jpg": "Convert for forms and email",
  "/compress-image": "Shrink photos for forms and email",
  "/ocr": "Copy text from a photo or scan",
};

const groups = Object.entries(menuGroups).map(([name, toolNames]) => ({
  name,
  items: toolNames.flatMap((toolName) => tools.find((tool) => tool.name === toolName) ?? []),
}));

export default function Home() {
  return (
    <>
      <SiteStructuredData />
      <main className="bg-white text-slate-900">
        <section className="bg-blue-50">
          <div className="mx-auto grid max-w-6xl items-center gap-12 px-5 pb-14 pt-10 sm:px-6 sm:pt-16 lg:grid-cols-[1.15fr_1fr] lg:pb-20">
            <div>
              <h1 className="text-[2.5rem] font-bold leading-[1.08] tracking-[-0.035em] text-slate-950 sm:text-[3.35rem]">
                Make your documents <span className="block text-blue-600">submission ready.</span>
              </h1>
              <p className="mt-5 max-w-lg text-lg leading-relaxed text-slate-700">
                Free PDF and photo tools for assignments, applications and forms. No sign-up, and your files stay on your device.
              </p>
              <div className="mt-8 flex max-w-xl flex-col gap-3 sm:flex-row">
                <div className="flex-1">
                  <ToolSearch />
                </div>
                <a href="#tools" className="flex h-14 items-center justify-center rounded-xl bg-blue-600 px-6 font-semibold text-white transition-colors hover:bg-blue-700">
                  Choose a tool
                </a>
              </div>
            </div>
            <HeroArt />
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-5 pt-14 sm:px-6 sm:pt-20">
          <h2 className="text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">What do you need to do?</h2>
          <ul className="mt-6 grid gap-3 sm:grid-cols-2 sm:gap-4">
            {jobs.map((job) => (
              <li key={job.href}>
                <Link href={job.href} className="flex h-full items-start gap-4 rounded-xl border border-slate-200 p-5 transition-colors hover:border-blue-600 hover:bg-blue-50/50">
                  <ToolIcon href={job.href} />
                  <span>
                    <span className="block text-lg font-semibold leading-snug text-slate-950">{job.title}</span>
                    <span className="mt-1 block leading-relaxed text-slate-600">{job.detail}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <section id="tools" className="mx-auto max-w-6xl scroll-mt-16 px-5 py-14 sm:px-6 sm:py-20">
          <h2 className="text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">All tools</h2>
          <div className="mt-8 grid gap-10 md:grid-cols-2 lg:grid-cols-3">
            {groups.map((group) => (
              <div key={group.name}>
                <h3 className="border-b border-slate-200 pb-3 font-semibold text-slate-950">{group.name}</h3>
                <ul className="mt-2">
                  {group.items.map((tool) => (
                    <li key={tool.href}>
                      <Link href={tool.href} className="-mx-2 flex items-center gap-3.5 rounded-lg px-2 py-2.5 transition-colors hover:bg-slate-100">
                        <ToolIcon href={tool.href} />
                        <span>
                          <span className="block font-semibold text-slate-900">{tool.name}</span>
                          <span className="block text-sm text-slate-600">{shortDescriptions[tool.href] ?? tool.description}</span>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>

        <section className="bg-slate-950 text-white">
          <div className="mx-auto grid max-w-6xl gap-8 px-5 py-14 sm:px-6 lg:grid-cols-[1fr_1.4fr] lg:gap-16 lg:py-16">
            <h2 className="text-balance text-2xl font-bold tracking-tight sm:text-3xl">Your files are not uploaded to us</h2>
            <div className="space-y-4 text-lg leading-relaxed text-slate-300">
              <p>The tools run inside your browser, on your own phone or computer. Your documents and photos are processed there, and the finished file is saved straight to your device.</p>
              <p>
                There is no account to create and nothing to pay.{" "}
                <Link href="/privacy" className="font-medium text-white underline underline-offset-4">Read the privacy policy</Link>
              </p>
            </div>
          </div>
        </section>

        <footer className="mx-auto max-w-6xl px-5 py-10 sm:px-6">
          <div className="flex flex-col gap-6 md:flex-row md:items-start md:justify-between">
            <div>
              <Link href="/" className="text-xl font-bold tracking-tight text-slate-950">Make<span className="text-blue-600">Udocs</span></Link>
              <p className="mt-2 text-sm text-slate-600">Document and photo tools for students and everyone else.</p>
            </div>
            <nav aria-label="Footer" className="flex flex-wrap gap-x-6 gap-y-3 text-sm font-medium text-slate-700">
              <Link href="/tools" className="hover:text-blue-700">All tools</Link>
              <Link href="/about" className="hover:text-blue-700">About</Link>
              <Link href="/contact" className="hover:text-blue-700">Contact</Link>
              <Link href="/report-issue" className="hover:text-blue-700">Report an issue</Link>
              <Link href="/privacy" className="hover:text-blue-700">Privacy</Link>
              <Link href="/terms" className="hover:text-blue-700">Terms</Link>
              <a href="mailto:support@makeudocs.com" className="hover:text-blue-700">support@makeudocs.com</a>
            </nav>
          </div>
          <p className="mt-8 border-t border-slate-200 pt-6 text-sm text-slate-500">© {new Date().getFullYear()} MakeUdocs</p>
        </footer>
      </main>
    </>
  );
}
