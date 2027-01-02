import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { SiteStructuredData } from "../components/SiteStructuredData";
import { ToolIcon } from "../components/ToolIcon";
import { shareImage } from "../lib/toolMetadata";

export const metadata: Metadata = {
  title: { absolute: "About MakeUdocs – Developed by Kumili Upendra" },
  description:
    "MakeUdocs was designed and developed by Kumili Upendra. Learn who made these free browser-based document and photo tools, and what they do.",
  alternates: {
    canonical: "https://makeudocs.com/about",
  },
  openGraph: {
    images: [shareImage],
    type: "website",
    url: "https://makeudocs.com/about",
    title: "About MakeUdocs – Developed by Kumili Upendra",
    description:
      "MakeUdocs was designed and developed by Kumili Upendra. Learn who made these free browser-based document and photo tools, and what they do.",
    siteName: "MakeUdocs",
  },
};

const popularTools = [
  { href: "/image-to-pdf", name: "Image to PDF" },
  { href: "/compress-pdf", name: "Compress PDF" },
  { href: "/passport-photo", name: "Passport Photo Maker" },
  { href: "/ocr", name: "Image to Text (OCR)" },
];

export default function AboutPage() {
  return (
    <>
      <SiteStructuredData />
      <main className="bg-white text-slate-900">
        <section className="bg-blue-50">
          <div className="mx-auto max-w-4xl px-5 pb-28 pt-12 sm:px-6 sm:pb-36 sm:pt-20">
            <h1 className="max-w-2xl text-[2.5rem] font-bold leading-[1.08] tracking-[-0.035em] text-slate-950 sm:text-[3.35rem]">
              Document work should be <span className="text-blue-600">simple.</span>
            </h1>
            <p className="mt-6 max-w-2xl text-lg leading-relaxed text-slate-700">
              MakeUdocs is a set of free tools for everyday document jobs: making a PDF from photos, shrinking a file,
              preparing a passport photo or copying text from a picture. The tools run in your browser, and there is no
              account to create.
            </p>
          </div>
        </section>

        <div className="mx-auto max-w-4xl px-5 sm:px-6">
          <section
            id="developer"
            aria-labelledby="developer-heading"
            className="-mt-16 scroll-mt-24 rounded-2xl border border-slate-200 bg-white p-6 sm:-mt-20 sm:p-10"
          >
            <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:gap-8">
              <Image
                src="/kumili-upendra.jpg"
                alt="Kumili Upendra, developer of MakeUdocs"
                width={640}
                height={640}
                unoptimized
                className="h-32 w-32 shrink-0 rounded-2xl object-cover sm:h-40 sm:w-40"
              />
              <div>
                <h2 id="developer-heading" className="text-[1.75rem] font-bold leading-tight tracking-tight text-slate-950 sm:text-4xl">
                  Hi, I&rsquo;m Kumili Upendra. I developed MakeUdocs.
                </h2>
                <p className="mt-3 leading-relaxed text-slate-600">
                  Electronics and Communication Engineering (ECE) graduate from Sarabhavaram
                </p>
              </div>
            </div>

            <div className="mt-8 max-w-[65ch] space-y-5 text-[1.0625rem] leading-relaxed text-slate-700">
              <p>
                Students and job applicants are often asked for files in a very particular form: one PDF instead of ten
                photos, a smaller file, or a passport photo in the right size. These are small jobs, but they can take a
                lot of time when you don&rsquo;t have the right tool.
              </p>
              <p>
                I built MakeUdocs to put those tools in one place. I wanted them to be free, easy to use on a phone, and
                clear enough that nobody needs instructions.
              </p>
              <p>
                Privacy matters to me too. Your documents and photos are processed on your own device, not uploaded to
                MakeUdocs.
              </p>
              <p>
                I designed and developed the site myself, and I&rsquo;m still improving it. If something doesn&rsquo;t
                work, or you need a tool that isn&rsquo;t here, please{" "}
                <Link href="/contact" className="font-medium text-blue-700 underline underline-offset-4 hover:text-blue-800">tell me</Link>.
              </p>
            </div>

            <p className="mt-8 border-t border-slate-200 pt-6">
              <span className="block text-lg font-semibold text-slate-950">Kumili Upendra</span>
              <span className="block text-slate-600">Developer of MakeUdocs</span>
            </p>
          </section>

          <div className="grid gap-10 py-14 sm:grid-cols-2 sm:gap-12 sm:py-20">
            <section>
              <h2 className="text-2xl font-bold tracking-tight text-slate-950">Who developed MakeUdocs?</h2>
              <p className="mt-3 leading-relaxed text-slate-700">
                MakeUdocs was designed and developed by{" "}
                <strong className="font-semibold text-slate-950">Kumili Upendra</strong>. It is an independent project,
                not a large company.
              </p>
            </section>
            <section>
              <h2 className="text-2xl font-bold tracking-tight text-slate-950">What MakeUdocs is for</h2>
              <p className="mt-3 leading-relaxed text-slate-700">
                Helping anyone get a document ready to submit, without paying or installing anything.
              </p>
            </section>
          </div>

          <section className="border-t border-slate-200 pb-16 pt-12 sm:pb-20">
            <h2 className="text-2xl font-bold tracking-tight text-slate-950">Try a tool</h2>
            <ul className="mt-6 grid gap-3 sm:grid-cols-2 sm:gap-4">
              {popularTools.map((tool) => (
                <li key={tool.href}>
                  <Link href={tool.href} className="flex items-center gap-4 rounded-xl border border-slate-200 p-4 font-semibold text-slate-950 transition-colors hover:border-blue-600 hover:bg-blue-50/50">
                    <ToolIcon href={tool.href} />
                    {tool.name}
                  </Link>
                </li>
              ))}
            </ul>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/tools" className="flex min-h-12 items-center rounded-xl bg-blue-600 px-6 font-semibold text-white transition-colors hover:bg-blue-700">
                See all tools
              </Link>
              <Link href="/report-issue" className="flex min-h-12 items-center rounded-xl border border-slate-300 px-6 font-semibold text-slate-800 transition-colors hover:border-blue-600">
                Report an issue
              </Link>
            </div>
          </section>
        </div>
      </main>
    </>
  );
}
