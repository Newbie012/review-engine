import type { Candidate } from "../../server/dashboard-data.ts";

const SHOWN = 50;

export type Suggestion = Pick<Candidate, "login" | "name"> & { id?: number; note?: string };

export function searchCandidates(candidates: Suggestion[], text: string): Suggestion[] {
  const wanted = text.toLowerCase();

  return candidates
    .map((candidate) => ({ candidate, rank: rankCandidate(candidate, wanted) }))
    .filter(({ rank }) => rank >= 0)
    .toSorted((a, b) => a.rank - b.rank || a.candidate.login.localeCompare(b.candidate.login))
    .slice(0, SHOWN)
    .map(({ candidate }) => candidate);
}

export function toLogin(text: string): string {
  return text.trim().replace(/^@/, "");
}

function rankCandidate({ login, name }: Suggestion, wanted: string): number {
  const names = [login, name ?? ""].map((text) => text.toLowerCase());

  return [
    names[0] === wanted,
    names.some((text) => text.startsWith(wanted)),
    names.some((text) => text.includes(wanted)),
  ].indexOf(true);
}
