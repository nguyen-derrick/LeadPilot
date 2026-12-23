import type { Metadata, Viewport } from "next";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import "./globals.css";
import { Header } from "@/components/header";
import { AppFooter } from "@/components/shell";
import { PilotProvider } from "@/lib/store";

const title = "LeadPilot: AI Lead Enrichment, Scoring and First Emails | Derrick Nguyen";
const description =
  "AI workflow that enriches each new sales lead, scores it, drafts the first email, and uses clear rules to choose who follows up.";

export const metadata: Metadata = {
  title,
  description,
  authors: [{ name: "Derrick Nguyen", url: "https://derricknguyen.vercel.app/" }],
  openGraph: { title, description, type: "website", siteName: "LeadPilot" },
  twitter: { card: "summary_large_image", title, description },
};

export const viewport: Viewport = {
  themeColor: "#faf9f7",
};

/** Light unless this visitor chose dark before. Runs before the first paint. */
const THEME_SCRIPT = `try{if(localStorage.getItem("theme")==="dark")document.documentElement.classList.add("dark")}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning className={`${GeistSans.variable} ${GeistMono.variable}`}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body>
        <PilotProvider live={Boolean(process.env.ANTHROPIC_API_KEY)}>
          <Header />
          <main className="s-wrap">{children}</main>
          <AppFooter
            note="Traceview, the company in the emails, is made up."
            code="https://github.com/nguyen-derrick/LeadPilot"
          />
        </PilotProvider>
      </body>
    </html>
  );
}
