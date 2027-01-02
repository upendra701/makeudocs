"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { KeyboardEvent, useId, useState } from "react";
import { searchTools } from "../data/tools";
import { ToolIcon } from "./ToolIcon";

export function ToolSearch() {
  const router = useRouter();
  const listId = useId();
  const [query, setQuery] = useState("");
  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);

  const results = searchTools(query).slice(0, 6);
  const showPanel = isOpen && query.trim() !== "";

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Escape") {
      setIsOpen(false);
    } else if (!showPanel || results.length === 0) {
      return;
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : -1;
      setActiveIndex((activeIndex + step + results.length) % results.length);
    } else if (event.key === "Enter") {
      event.preventDefault();
      router.push(results[activeIndex].href);
    }
  };

  return (
    <div
      className="relative"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setIsOpen(false);
      }}
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-500"
      >
        <circle cx="11" cy="11" r="6.5" />
        <path d="m16 16 4.5 4.5" />
      </svg>
      <input
        type="text"
        role="combobox"
        aria-label="Search for a tool"
        aria-expanded={showPanel}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={showPanel && results.length > 0 ? `${listId}-${activeIndex}` : undefined}
        autoComplete="off"
        enterKeyHint="go"
        placeholder="Try “jpg to pdf” or “passport”"
        value={query}
        onFocus={() => setIsOpen(true)}
        onChange={(event) => {
          setQuery(event.target.value);
          setActiveIndex(0);
          setIsOpen(true);
        }}
        onKeyDown={handleKeyDown}
        className="h-14 w-full rounded-xl border border-slate-300 bg-white pl-12 pr-4 text-base text-slate-900 outline-none transition placeholder:text-slate-500 focus:border-blue-600 focus:ring-4 focus:ring-blue-600/15"
      />

      {showPanel && (
        <div className="absolute inset-x-0 top-full z-20 mt-2 overflow-hidden rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl shadow-slate-900/10">
          {results.length > 0 ? (
            <ul id={listId} role="listbox" aria-label="Matching tools">
              {results.map((tool, index) => (
                <li key={tool.href} id={`${listId}-${index}`} role="option" aria-selected={index === activeIndex}>
                  <Link
                    href={tool.href}
                    tabIndex={-1}
                    onMouseEnter={() => setActiveIndex(index)}
                    className={`flex items-center gap-3 rounded-lg px-2.5 py-2 ${index === activeIndex ? "bg-slate-100" : ""}`}
                  >
                    <ToolIcon href={tool.href} size="sm" />
                    <span className="font-medium text-slate-900">{tool.name}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p id={listId} className="px-3 py-3 text-sm text-slate-600">
              No tool matches that.{" "}
              <Link href="/tools" className="font-semibold text-blue-700 underline underline-offset-2">
                See all tools
              </Link>
            </p>
          )}
        </div>
      )}
    </div>
  );
}
