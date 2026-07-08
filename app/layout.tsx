import type { Metadata } from "next";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import "./globals.css";
import { PilotProvider } from "@/lib/store";
import { Header } from "@/components/header";

export const metadata: Metadata = {
  title: "LeadPilot",
  description:
    "AI inbound lead triage: enrich, score, route, and draft first-touch outreach with an LLM pipeline.",
};

const THEME_SCRIPT = `try{var t=localStorage.getItem("theme");var d=t?t==="dark":matchMedia("(prefers-color-scheme: dark)").matches;document.documentElement.classList.toggle("dark",d)}catch(e){}`;

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const demoMode = !process.env.ANTHROPIC_API_KEY;

  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${GeistSans.variable} ${GeistMono.variable}`}
    >
      <body className="min-h-dvh antialiased">
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
        <PilotProvider>
          <Header demoMode={demoMode} />
          <main className="mx-auto w-full max-w-6xl px-4 pb-24 pt-6 md:px-8">
            {children}
          </main>
          <footer className="border-t border-edge">
            <div className="mx-auto flex w-full max-w-6xl items-center justify-between px-4 py-5 text-xs text-ink-faint md:px-8">
              <span>
                Synthetic leads for a fictional vendor. Routing is
                deterministic TypeScript; only enrich, score, and draft touch
                the LLM.
              </span>
            </div>
          </footer>
        </PilotProvider>
      </body>
    </html>
  );
}
