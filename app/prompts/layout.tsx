import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "LeadPilot: The AI Prompts | Derrick Nguyen",
  description: "The exact instructions LeadPilot gives Claude to read, score and write to each sales lead.",
};

export default function PromptsLayout({ children }: { children: React.ReactNode }) {
  return children;
}
