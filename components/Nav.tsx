"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

const NAV = [
  ["/", "Radar"],
  ["/try", "Try AI"],
  ["/artists", "Artists"],
  ["/whispers", "Whispers"],
] as const;

export function Nav() {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [path]);
  const active = (href: string) => (href === "/" ? path === "/" || path.startsWith("/event") : path.startsWith(href));
  const cls = (href: string) =>
    `whitespace-nowrap px-3.5 py-1.5 rounded-full transition ${active(href) ? "bg-white/12 text-white font-semibold shadow-[inset_0_0_0_1px_rgba(255,255,255,.15)]" : "muted hover:text-white hover:bg-white/5"}`;
  return (
    <>
      {/* Laptop / tablet */}
      <nav className="hidden sm:flex gap-1 text-[13.5px]">
        {NAV.map(([href, label]) => <Link key={href} href={href} className={cls(href)}>{label}</Link>)}
      </nav>
      {/* Phone: menu button + dropdown */}
      <div className="sm:hidden relative">
        <button aria-label="Menu" aria-expanded={open} onClick={() => setOpen((o) => !o)} className="w-10 h-10 grid place-items-center rounded-full hover:bg-white/10">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            {open ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
          </svg>
        </button>
        {open && (
          <div className="absolute right-0 mt-3 w-48 rounded-2xl border border-white/12 bg-[#120b24]/95 backdrop-blur-xl p-2 shadow-[0_30px_80px_-20px_rgba(0,0,0,.9)] z-50 flex flex-col gap-1 reveal">
            {NAV.map(([href, label]) => <Link key={href} href={href} className={`${cls(href)} !py-2.5 !text-[15px]`}>{label}</Link>)}
          </div>
        )}
      </div>
    </>
  );
}
