"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { menuGroups, tools } from "../data/tools";
import { ToolIcon } from "./ToolIcon";

type MenuName = keyof typeof menuGroups;

const menus = (Object.keys(menuGroups) as MenuName[]).map((name) => ({
  name,
  items: menuGroups[name].flatMap((toolName) => tools.find((tool) => tool.name === toolName) ?? []),
}));

function Chevron({ open }: { open: boolean }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`h-4 w-4 transition-transform ${open ? "rotate-180" : ""}`}
    >
      <path d="m4 6 4 4 4-4" />
    </svg>
  );
}

export function Header() {
  const [openMenu, setOpenMenu] = useState<MenuName | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const headerRef = useRef<HTMLElement>(null);

  const closeAll = () => {
    setOpenMenu(null);
    setMobileOpen(false);
  };

  useEffect(() => {
    const handlePointer = (event: MouseEvent) => {
      if (!headerRef.current?.contains(event.target as Node)) setOpenMenu(null);
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeAll();
    };

    document.addEventListener("mousedown", handlePointer);
    document.addEventListener("keydown", handleKey);

    return () => {
      document.removeEventListener("mousedown", handlePointer);
      document.removeEventListener("keydown", handleKey);
    };
  }, []);

  return (
    <header ref={headerRef} className="sticky top-0 z-50 border-b border-slate-200 bg-white">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-6 px-5 sm:px-6">
        <Link href="/" onClick={closeAll} className="text-2xl font-bold tracking-tight text-slate-950">
          Make<span className="text-blue-600">Udocs</span>
        </Link>

        <nav className="hidden items-center gap-1 md:flex" aria-label="Main navigation">
          {menus.map(({ name, items }, index) => {
            const isOpen = openMenu === name;

            return (
              <div key={name} className="relative">
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setOpenMenu(isOpen ? null : name)}
                  className={`flex items-center gap-1 rounded-lg px-3 py-2 text-[15px] font-medium transition-colors ${isOpen ? "bg-slate-100 text-slate-950" : "text-slate-700 hover:bg-slate-100 hover:text-slate-950"}`}
                >
                  {name}
                  <Chevron open={isOpen} />
                </button>

                {/* Always in the page, so search engines can follow these links. */}
                <ul className={`${isOpen ? "" : "hidden"} absolute top-full mt-2 w-72 rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl shadow-slate-900/10 ${index === menus.length - 1 ? "right-0" : "left-0"}`}>
                  {items.map((tool) => (
                    <li key={tool.href}>
                      <Link href={tool.href} onClick={closeAll} className="flex items-center gap-3 rounded-lg px-2.5 py-2 text-[15px] font-medium text-slate-800 hover:bg-slate-100">
                        <ToolIcon href={tool.href} size="sm" />
                        {tool.name}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
          <Link href="/tools" onClick={closeAll} className="rounded-lg px-3 py-2 text-[15px] font-medium text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-950">
            All tools
          </Link>
        </nav>

        <button
          type="button"
          aria-label={mobileOpen ? "Close menu" : "Open menu"}
          aria-expanded={mobileOpen}
          onClick={() => setMobileOpen(!mobileOpen)}
          className="-mr-2 flex h-11 w-11 items-center justify-center rounded-lg text-slate-800 hover:bg-slate-100 md:hidden"
        >
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="h-6 w-6">
            <path d={mobileOpen ? "M6 6l12 12M18 6 6 18" : "M4 7h16M4 12h16M4 17h16"} />
          </svg>
        </button>
      </div>

      {mobileOpen && (
        <nav aria-label="Main navigation" className="max-h-[calc(100dvh-4rem)] overflow-y-auto border-t border-slate-200 px-5 pb-8 pt-2 md:hidden">
          {menus.map(({ name, items }) => (
            <div key={name} className="mt-4">
              <p className="text-sm font-semibold text-slate-500">{name}</p>
              <ul className="mt-1">
                {items.map((tool) => (
                  <li key={tool.href}>
                    <Link href={tool.href} onClick={closeAll} className="flex min-h-12 items-center gap-3 font-medium text-slate-900">
                      <ToolIcon href={tool.href} size="sm" />
                      {tool.name}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
          <Link href="/tools" onClick={closeAll} className="mt-5 flex min-h-12 items-center justify-center rounded-xl bg-blue-600 font-semibold text-white">
            All tools
          </Link>
        </nav>
      )}
    </header>
  );
}
