import type { ActiveRun } from "../../server/dashboard-data.ts";
import type { RunMetrics } from "../../review/run-metrics.ts";
import { toVerdict } from "../../review/verdict.ts";
import { formatCount } from "@/lib/format";

const MODES: Record<string, string> = {
  review: "Review",
  reply: "Answer to a comment",
  learn: "Learned from the merge",
  rejected: "Too big to review",
};

export function isReviewing({ trigger }: ActiveRun): boolean {
  return trigger === "review" || trigger === "again";
}

export function describeActive(run: ActiveRun): string {
  if (isReviewing(run)) {
    return "Reviewing";
  }

  return run.trigger === "reply" ? "Answering" : "Learning";
}

export function describeMode({ mode }: RunMetrics): string {
  return MODES[mode] ?? mode;
}

export function describeRun(run: RunMetrics): string {
  const { mode, status, score } = run;

  if (status === "failed") {
    return `${describeMode(run)}: it didn't finish`;
  }

  return mode === "review" && score !== null
    ? `${describeMode(run)}: ${toVerdict(score).toLowerCase()}`
    : describeMode(run);
}

export function describeResult({ mode, status, score, findings, outcome }: RunMetrics): string {
  if (status === "failed") {
    return "Didn't finish";
  }

  if (mode === "learn") {
    return `${outcome.fixed} fixed, ${outcome.declined} declined, ${outcome.missed} missed`;
  }

  return [
    ...(score === null ? [] : [`${score}/5`]),
    ...(findings.length === 0 ? [] : [formatCount(findings.length, "finding")]),
  ].join(", ");
}
