"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Plane } from "./icons";
import { AppHeader } from "./shell";
import { ThemeToggle } from "./theme-toggle";

const LINKS = [
  { href: "/", label: "Leads" },
  { href: "/rules", label: "Rules" },
  { href: "/prompts", label: "Prompts" },
];

export function Header() {
  const pathname = usePathname();
  const current = pathname.startsWith("/lead") ? "/" : pathname;

  return (
    <AppHeader name="LeadPilot" home={<Link href="/">LeadPilot</Link>} icon={<Plane />} theme={<ThemeToggle />}>
      <nav className="s-nav" aria-label="LeadPilot">
        {LINKS.map(({ href, label }) => (
          <Link key={href} href={href} aria-current={current === href ? "page" : undefined}>
            {label}
          </Link>
        ))}
      </nav>
    </AppHeader>
  );
}
