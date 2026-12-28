import { listFindings } from "../../metrics-report/findings.ts";
import { summarize } from "../../metrics-report/summary.ts";
import type { RunMetrics } from "../../review/run-metrics.ts";
import { formatCount, formatDuration, formatMoney, formatShare } from "@/lib/format";
import { isWithin, type Period, type Span } from "@/lib/period";
import { toTone } from "@/lib/pulls";
import { TONES } from "@/lib/tones";

export type Series = { name: string; color: string; values: number[] };

export type Figure = {
  name: string;
  value: string;
  note: string;
  change: string | null;
  series: Series[];
  format: (value: number) => string;
};

type Item = { time: string };

export function buildFigures(allRuns: RunMetrics[], period: Period): Figure[] {
  const keepRuns = (span: Span) => allRuns.filter(({ finishedAt }) => isWithin(finishedAt, span));
  const runs = keepRuns(period);
  const now = summarize(runs);
  const before = summarize(keepRuns(period.previous));

  const reviews = runs
    .filter(({ mode }) => mode === "review")
    .map((run) => ({ ...run, time: run.finishedAt, tone: toTone(run.score) }));

  const findings = listFindings(allRuns)
    .filter(({ foundAt }) => isWithin(foundAt, period))
    .map((finding) => ({ ...finding, time: finding.foundAt }));

  const resolved = findings.filter(({ resolvedAt }) => resolvedAt !== null);
  const unresolved = findings.filter(({ resolvedAt }) => resolvedAt === null);
  const count = (items: Item[]) => split(items, period).map((part) => part.length);

  return [
    {
      name: "Findings",
      value: String(now.findings),
      note: now.proven === null ? "none reproduced" : `${formatShare(now.proven)} reproduced`,
      change: compare(now.findings, before.findings),
      format: String,
      series: [
        {
          name: "Major",
          color: "var(--bad)",
          values: count(findings.filter(({ severity }) => severity === "major")),
        },
        {
          name: "Moderate",
          color: "var(--fair)",
          values: count(findings.filter(({ severity }) => severity === "moderate")),
        },
        {
          name: "Nitpick",
          color: "var(--quiet)",
          values: count(findings.filter(({ severity }) => severity === "nitpick")),
        },
      ],
    },
    {
      name: "Resolved",
      value: findings.length === 0 ? "–" : formatShare(resolved.length / findings.length),
      note: `${resolved.length} of ${formatCount(findings.length, "finding")}`,
      change: null,
      format: String,
      series: [
        { name: "Resolved", color: "var(--good)", values: count(resolved) },
        { name: "Not resolved", color: "var(--quiet)", values: count(unresolved) },
      ],
    },
    {
      name: "Reviews",
      value: String(now.reviews),
      note: `of ${formatCount(now.pulls, "pull request")}`,
      change: compare(now.reviews, before.reviews),
      format: String,
      series: TONES.map(({ tone, name, color }) => ({
        name,
        color,
        values: count(reviews.filter((review) => review.tone === tone)),
      })),
    },
  ];
}

export function buildCostFigures(allRuns: RunMetrics[], period: Period): Figure[] {
  const keepRuns = (span: Span) => allRuns.filter(({ finishedAt }) => isWithin(finishedAt, span));
  const runs = keepRuns(period);
  const now = summarize(runs);
  const before = summarize(keepRuns(period.previous));

  const durations = runs.flatMap(({ mode, finishedAt, usage }) => {
    return mode !== "review" || usage === null
      ? []
      : { time: finishedAt, minutes: usage.seconds / 60 };
  });

  const spent = runs.map(({ finishedAt, usage }) => ({ time: finishedAt, cost: usage?.cost ?? 0 }));

  return [
    {
      name: "Time per review",
      value: now.minutes === null ? "–" : formatMinutes(now.minutes),
      note:
        durations.length === 0
          ? "no reviews"
          : `longest ${formatMinutes(Math.max(...durations.map(({ minutes }) => minutes)))}`,
      change: compare(now.minutes, before.minutes),
      format: formatMinutes,
      series: [
        {
          name: "Average time",
          color: "var(--plain)",
          values: split(durations, period).map(
            (part) => sum(part.map(({ minutes }) => minutes)) / Math.max(part.length, 1),
          ),
        },
      ],
    },
    {
      name: "Cost",
      value: formatMoney(now.cost),
      note: now.pulls === 0 ? "no reviews" : `${formatMoney(now.cost / now.pulls)} each PR`,
      change: compare(now.cost, before.cost),
      format: formatMoney,
      series: [
        {
          name: "Cost",
          color: "var(--plain)",
          values: split(spent, period).map((part) => sum(part.map(({ cost }) => cost))),
        },
      ],
    },
  ];
}

export function sum(values: number[]): number {
  return values.reduce((total, value) => total + value, 0);
}

function formatMinutes(minutes: number): string {
  return formatDuration(minutes * 60);
}

function split<T extends Item>(items: T[], { parts }: Period): T[][] {
  return parts.map((part) => items.filter(({ time }) => isWithin(time, part)));
}

function compare(now: number | null, before: number | null): string | null {
  if (now === null || before === null || before === 0) {
    return null;
  }

  const percent = Math.round((now / before - 1) * 100);
  return `${percent > 0 ? "+" : ""}${percent}%`;
}
