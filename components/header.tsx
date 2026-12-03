"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ThemeToggle } from "./theme-toggle";

const LINKS = [
  { href: "/", label: "Inbox" },
  { href: "/rules", label: "Rules" },
  { href: "/prompts", label: "Prompts" },
];

export function Header({ demoMode }: { demoMode: boolean }) {
  const pathname = usePathname();

  return (
    <header className="sticky top-0 z-40 border-b border-edge bg-canvas/85 backdrop-blur-md">
      <div className="mx-auto flex h-14 w-full max-w-[1400px] items-center justify-between gap-4 px-4 md:px-7">
        <div className="flex items-center gap-3">
          <Link href="/" className="group flex items-center gap-2.5">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-accent text-[13px] font-bold text-white shadow-soft">
              L
            </span>
            <span className="flex flex-col leading-none">
              <span className="text-[15px] font-semibold tracking-tight text-ink">
                LeadPilot
              </span>
              <span className="mt-1 text-[12px] font-medium text-ink-soft">
                by Derrick Nguyen
              </span>
            </span>
          </Link>

          <span
            className={`chip ml-1 ${
              demoMode
                ? "border-edge bg-panel text-ink-dim"
                : "border-ok/30 bg-ok-soft text-ok"
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                demoMode ? "bg-ink-faint" : "bg-ok animate-breathe"
              }`}
            />
            {demoMode ? "Demo mode" : "Live · Claude"}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <nav className="flex items-center gap-0.5 rounded-lg border border-edge bg-panel p-0.5">
            {LINKS.map((link) => {
              const active =
                link.href === "/"
                  ? pathname === "/" || pathname.startsWith("/lead")
                  : pathname === link.href;
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  aria-current={active ? "page" : undefined}
                  className={`rounded-[6px] px-3 py-1.5 text-[13px] font-medium transition-colors ${
                    active
                      ? "bg-canvas-2 text-ink"
                      : "text-ink-dim hover:text-ink"
                  }`}
                >
                  {link.label}
                </Link>
              );
            })}
          </nav>
          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}
