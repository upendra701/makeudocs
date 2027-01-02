import Link from "next/link";
import { menuGroups, tools } from "../data/tools";

const groups = Object.entries(menuGroups).map(([name, toolNames]) => ({
  name,
  items: toolNames.flatMap((toolName) => tools.find((tool) => tool.name === toolName) ?? []),
}));

const siteLinks = [
  { name: "All tools", href: "/tools" },
  { name: "About", href: "/about" },
  { name: "Contact", href: "/contact" },
  { name: "Report an issue", href: "/report-issue" },
  { name: "Privacy", href: "/privacy" },
  { name: "Terms", href: "/terms" },
];

function LinkList({ name, items }: { name: string; items: { name: string; href: string }[] }) {
  return (
    <nav aria-label={name}>
      <p className="text-sm font-semibold text-slate-950">{name}</p>
      <ul className="mt-3 space-y-1">
        {items.map((item) => (
          <li key={item.href}>
            <Link href={item.href} className="inline-block py-1 text-sm text-slate-600 hover:text-blue-700">{item.name}</Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export function Footer() {
  return (
    <footer className="border-t border-slate-200 bg-white">
      <div className="mx-auto max-w-6xl px-5 py-12 sm:px-6">
        <div className="grid grid-cols-2 gap-x-6 gap-y-10 lg:grid-cols-[1.5fr_1fr_1fr_1fr_1fr]">
          <div className="col-span-2 lg:col-span-1">
            <Link href="/" className="text-xl font-bold tracking-tight text-slate-950">Make<span className="text-blue-600">Udocs</span></Link>
            <p className="mt-2 max-w-xs text-sm leading-relaxed text-slate-600">Document and photo tools for students and everyone else.</p>
            <a href="mailto:support@makeudocs.com" className="mt-3 inline-block py-1 text-sm font-medium text-slate-700 hover:text-blue-700">support@makeudocs.com</a>
          </div>
          {groups.map((group) => <LinkList key={group.name} {...group} />)}
          <LinkList name="MakeUdocs" items={siteLinks} />
        </div>
        <p className="mt-10 flex flex-wrap gap-x-6 gap-y-2 border-t border-slate-200 pt-6 text-sm text-slate-500">
          <span>© {new Date().getFullYear()} MakeUdocs</span>
          <span>
            Developed by{" "}
            <Link href="/about#developer" className="font-medium text-slate-700 hover:text-blue-700">Kumili Upendra</Link>
          </span>
        </p>
      </div>
    </footer>
  );
}
