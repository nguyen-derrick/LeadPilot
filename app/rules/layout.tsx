import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "LeadPilot: Lead Routing Rules | Derrick Nguyen",
  description: "Set the score and company size that decide who follows up, and see which leads would move.",
};

export default function RulesLayout({ children }: { children: React.ReactNode }) {
  return children;
}
