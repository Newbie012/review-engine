import { settings } from "./settings.ts";
import type { Severity } from "./run-metrics.ts";

export type OpenFinding = {
  number: number;
  severity: Severity;
  title: string;
  commentId: number | null;
};

export type Progress = {
  reviews: number;
  reviewLimit: number;
  unreviewedPushes: number;
  note: string;
  summary: string;
  checked: string[];
  isRejected: boolean;
  findings: OpenFinding[];
  lastNumber: number;
  readAt: string;
  guestSha?: string;
};

export type Status = { state: "pending" | "success" | "failure" | "error"; description: string };

export const NO_PROGRESS: Progress = {
  reviews: 0,
  reviewLimit: settings.maxReviews,
  unreviewedPushes: 0,
  note: "",
  summary: "",
  checked: [],
  isRejected: false,
  findings: [],
  lastNumber: 0,
  readAt: "",
};

export function findScore({ isRejected, findings }: Progress): number {
  const severities = new Set(findings.map(({ severity }) => severity));

  if (isRejected) {
    return 1;
  }

  if (severities.has("major")) {
    return 2;
  }

  if (severities.has("moderate")) {
    return 3;
  }

  return severities.has("nitpick") ? 4 : 5;
}

export function isPaused({ unreviewedPushes }: Progress): boolean {
  return unreviewedPushes > 0;
}

export function toStatus(progress: Progress): Status {
  if (isPaused(progress)) {
    return { state: "pending", description: `Paused after ${progress.reviews} reviews` };
  }

  const score = findScore(progress);
  return { state: score >= 4 ? "success" : "failure", description: `${score}/5` };
}
