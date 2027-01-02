import type { ReactNode } from "react";

/** The title block at the top of every tool page. */
export function ToolHeader({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="mx-auto max-w-2xl text-center">
      <h1 className="text-balance text-4xl font-bold leading-[1.1] tracking-[-0.035em] text-slate-950 sm:text-5xl">{title}</h1>
      <p className="mt-4 text-pretty text-lg leading-relaxed text-slate-700">{children}</p>
    </div>
  );
}
