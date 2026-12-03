"use client";

import { useEffect, useState } from "react";
import { Moon, Sun } from "@phosphor-icons/react";

export function ThemeToggle() {
  const [dark, setDark] = useState<boolean | null>(null);

  useEffect(() => {
    setDark(document.documentElement.classList.contains("dark"));
  }, []);

  const toggle = () => {
    const next = !document.documentElement.classList.contains("dark");
    document.documentElement.classList.toggle("dark", next);
    try {
      localStorage.setItem("theme", next ? "dark" : "light");
    } catch {
      // private mode: the toggle still works for this visit
    }
    setDark(next);
  };

  return (
    <button
      onClick={toggle}
      aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
      className="flex h-8 w-8 items-center justify-center rounded-lg border border-edge bg-panel text-ink-dim transition-colors hover:border-edge-strong hover:text-ink active:scale-95"
    >
      {dark === null ? (
        <span className="block h-4 w-4" />
      ) : dark ? (
        <Sun size={15} weight="bold" />
      ) : (
        <Moon size={15} weight="bold" />
      )}
    </button>
  );
}
