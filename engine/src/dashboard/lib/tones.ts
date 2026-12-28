import type { Tone } from "@/lib/pulls";

export const TONES: { tone: Tone; name: string; color: string }[] = [
  { tone: "good", name: "Good to merge", color: "var(--good)" },
  { tone: "fair", name: "Needs a fix", color: "var(--fair)" },
  { tone: "bad", name: "Don't merge", color: "var(--bad)" },
  { tone: "none", name: "Didn't finish", color: "var(--quiet)" },
];
