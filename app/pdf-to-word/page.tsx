"use client";

import { useRef, useState } from "react";
import { convertPdfToWord } from "./lib/convertPdf";
import type { ConversionMode, ConversionResult } from "./lib/convertPdf";

const MODES: { key: ConversionMode; label: string; description: string }[] = [
  {
    key: "editable",
    label: "Editable text",
    description: "Real paragraphs, headings, lists, tables and pictures you can change in Word.",
  },
  {
    key: "pictures",
    label: "Exact look",
    description: "Each page becomes one picture. It looks the same as the PDF, but the text cannot be edited.",
  },
];

const FEATURES = [
  {
    icon: "✏️",
    title: "Ready to edit",
    text: "Text, headings, lists and tables become normal Word content.",
  },
  {
    icon: "🔒",
    title: "Private",
    text: "The PDF is converted in your browser and is not uploaded to MakeUdocs.",
  },
  {
    icon: "🖼️",
    title: "Pictures included",
    text: "Photos and drawings are placed where they were in the PDF.",
  },
];

function getErrorMessage(error: unknown): string {
  const text = error instanceof Error ? `${error.name} ${error.message}` : "";

  if (/password/i.test(text)) {
    return "This PDF needs a password to open. Remove the password first, then try again.";
  }
  if (/InvalidPDF|Invalid PDF|MissingPDF|structure/i.test(text)) {
    return "This file could not be read. It may be damaged or not a PDF.";
  }
  return "This PDF could not be converted. Try the \"Exact look\" option or another file.";
}

function download(blob: Blob, pdfName: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${pdfName.replace(/\.pdf$/i, "")}.docx`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function PdfToWordPage() {
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [mode, setMode] = useState<ConversionMode>("editable");
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [result, setResult] = useState<ConversionResult | null>(null);
  const [error, setError] = useState("");

  const convert = async (selected: File) => {
    setBusy(true);
    setError("");
    setResult(null);
    setProgress(1);

    try {
      const data = new Uint8Array(await selected.arrayBuffer());
      const converted = await convertPdfToWord(data, mode, (fraction) =>
        setProgress(Math.min(99, Math.round(fraction * 100)))
      );
      setResult(converted);
      download(converted.blob, selected.name);
    } catch (err) {
      console.error("PDF to Word failed:", err);
      setError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const choose = (next: File | undefined) => {
    if (!next) return;
    if (next.type !== "application/pdf" && !next.name.toLowerCase().endsWith(".pdf")) {
      setError("Please select a PDF file.");
      return;
    }
    setFile(next);
    setError("");
    setResult(null);
  };

  const selectMode = (next: ConversionMode) => {
    setMode(next);
    setResult(null);
    setError("");
  };

  return <main className="min-h-screen bg-zinc-50 px-6 py-10 text-zinc-900 sm:py-14"><div className="mx-auto max-w-5xl"><div className="mx-auto max-w-3xl text-center"><div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl border border-blue-100 bg-blue-50 text-3xl shadow-sm">📄</div><p className="mt-5 text-xs font-extrabold uppercase tracking-[.2em] text-blue-600">MakeUdocs Convert</p><h1 className="mt-3 text-4xl font-extrabold tracking-tight text-zinc-950 sm:text-5xl">PDF to Word Converter</h1><p className="mx-auto mt-4 max-w-2xl text-base leading-7 text-zinc-500">Turn your PDF into a Word document with text, tables and pictures you can edit.</p></div>
  <section className="mt-10 rounded-[28px] border border-zinc-200 bg-white p-5 shadow-[0_24px_60px_rgba(15,23,42,.07)] sm:p-7">{!file ? <label htmlFor="pdf-to-word-file" className="group flex min-h-[300px] cursor-pointer flex-col items-center justify-center rounded-[22px] border-2 border-dashed border-zinc-300 bg-gradient-to-b from-white to-slate-50 px-6 text-center transition hover:-translate-y-0.5 hover:border-blue-300 hover:bg-blue-50/30"><input ref={inputRef} id="pdf-to-word-file" type="file" accept="application/pdf,.pdf" className="hidden" onChange={(e) => choose(e.target.files?.[0])}/><span className="flex h-20 w-20 items-center justify-center rounded-[24px] bg-blue-50 text-4xl shadow-sm">📄</span><h2 className="mt-6 text-xl font-extrabold text-zinc-950">Select a PDF</h2><p className="mt-2 text-sm text-zinc-500">You can edit the text, tables and pictures in Word.</p><span className="mt-6 rounded-xl bg-gradient-to-r from-blue-600 to-blue-700 px-6 py-3 text-sm font-extrabold text-white shadow-[0_12px_28px_rgba(37,99,235,.22)]">Choose PDF →</span></label> : <div className="space-y-5"><div className="flex flex-col gap-4 rounded-2xl border border-blue-100 bg-blue-50/50 p-4 sm:flex-row sm:items-center sm:justify-between"><div className="flex min-w-0 items-center gap-3"><span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-white text-2xl shadow-sm">📄</span><div className="min-w-0"><p className="truncate text-sm font-extrabold text-zinc-900">{file.name}</p><p className="mt-1 text-xs text-zinc-500">{(file.size / 1024 / 1024).toFixed(2)} MB · PDF</p></div></div><button type="button" onClick={() => inputRef.current?.click()} disabled={busy} className="rounded-xl border border-zinc-200 bg-white px-4 py-2.5 text-xs font-extrabold text-zinc-700 shadow-sm hover:border-blue-200 hover:text-blue-600">Choose another</button><input ref={inputRef} id="pdf-to-word-file-replace" type="file" accept="application/pdf,.pdf" className="hidden" onChange={(e) => choose(e.target.files?.[0])}/></div><div className="rounded-2xl border border-zinc-200 bg-zinc-50 p-5">
    <h2 className="text-base font-extrabold">Choose the type of Word file</h2>
    <div className="mt-4 grid gap-3 sm:grid-cols-2">
      {MODES.map((option) => (
        <button key={option.key} type="button" onClick={() => selectMode(option.key)} disabled={busy} aria-pressed={mode === option.key} className={`rounded-2xl border p-4 text-left transition ${mode === option.key ? "border-blue-500 bg-blue-50 ring-2 ring-blue-100" : "border-zinc-200 bg-white hover:border-blue-300"}`}>
          <span className="text-sm font-extrabold text-zinc-900">{option.label}</span>
          <span className="mt-1 block text-xs leading-5 text-zinc-500">{option.description}</span>
        </button>
      ))}
    </div>
    <button type="button" onClick={() => convert(file)} disabled={busy} className="mt-5 w-full rounded-2xl bg-gradient-to-r from-blue-600 to-blue-700 px-5 py-4 text-sm font-extrabold text-white shadow-[0_16px_34px_rgba(37,99,235,.2)] transition hover:-translate-y-0.5 disabled:cursor-wait disabled:opacity-70">{busy ? `Converting… ${progress}%` : "Convert to Word →"}</button>{busy && <div className="mt-4 h-2 overflow-hidden rounded-full bg-blue-100"><div className="h-full rounded-full bg-blue-600 transition-all" style={{width:`${progress}%`}}/></div>}{result && !busy && <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
      <p className="font-bold">✓ Your Word document is ready ({result.pageCount} page{result.pageCount === 1 ? "" : "s"}).</p>
      <button type="button" onClick={() => download(result.blob, file.name)} className="mt-3 rounded-xl border border-emerald-300 bg-white px-4 py-2.5 text-xs font-extrabold text-emerald-800 hover:bg-emerald-100">Download again</button>
    </div>}
    {result && !busy && mode === "editable" && result.picturePages > 0 && <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-amber-800">{result.picturePages === result.pageCount ? "This PDF is a scan" : `${result.picturePages} of ${result.pageCount} pages are scans`}, so there is no text to edit there. {result.picturePages === 1 && result.pageCount === 1 ? "The page was" : "Those pages were"} added as pictures.</div>}
    {result && !busy && result.hiddenTextPages > 0 && <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-amber-800">{result.hiddenTextPages === result.pageCount ? "This PDF is made of" : `${result.hiddenTextPages} of ${result.pageCount} pages are`} page pictures with hidden text behind them. The Word file has that text, but not the photos, table lines or bold and italic text from the pictures. To keep the look instead, choose “Exact look”.</div>}</div></div>}{error && <div className="mt-5 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm leading-6 text-red-700">{error}</div>}</section>
  <section className="mt-6 grid gap-3 sm:grid-cols-3">
    {FEATURES.map((feature) => (
      <div key={feature.title} className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm"><span className="text-xl">{feature.icon}</span><h3 className="mt-3 text-sm font-extrabold">{feature.title}</h3><p className="mt-1 text-xs leading-5 text-zinc-500">{feature.text}</p></div>
    ))}
  </section>
  <div className="mt-6 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs leading-5 text-amber-800"><strong>Good to know:</strong> Letters, reports, assignments and résumés convert best. Complex designs can look a little different in Word, so check the result before you send it.</div></div></main>;
}
