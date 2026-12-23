"use client";

import { Moon, Sun } from "@phosphor-icons/react";

/** Both icons are in the page and CSS picks one, so there is no flash on load. */
export function ThemeToggle() {
  const toggle = () => {
    const dark = document.documentElement.classList.toggle("dark");
    try {
      localStorage.setItem("theme", dark ? "dark" : "light");
    } catch {
      // Private mode. The button still works for this visit.
    }
  };

  return (
    <button type="button" onClick={toggle} aria-label="Switch Between Light and Dark" className="s-theme">
      <Moon size={18} className="dark:hidden" />
      <Sun size={18} className="hidden dark:block" />
    </button>
  );
}
