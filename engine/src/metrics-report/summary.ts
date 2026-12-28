import type { RunMetrics } from "../review/run-metrics.ts";

export type Summary = {
  pulls: number;
  reviews: number;
  tooBig: number;
  failed: number;
  score: number | null;
  findings: number;
  proven: number | null;
  fixed: number;
  declined: number;
  missed: number;
  right: number | null;
  found: number | null;
  minutes: number | null;
  cost: number;
  tokens: number;
};

export type ReviewedPull = {
  repository: string;
  number: number;
  title: string;
  score: number | null;
  reviews: number;
  findings: number;
  cost: number;
  finishedAt: string;
};

export function summarize(runs: RunMetrics[]): Summary {
  const reviews = runs.filter(isReview);
  const usages = runs.flatMap(({ usage }) => usage ?? []);
  const reviewUsages = reviews.flatMap(({ usage }) => usage ?? []);
  const pulls = listPulls(runs);
  const findings = runs.flatMap((run) => run.findings);
  const proven = findings.filter(({ proof }) => proof !== "");
  const fixed = sum(runs.map(({ outcome }) => outcome.fixed));
  const declined = sum(runs.map(({ outcome }) => outcome.declined));
  const missed = sum(runs.map(({ outcome }) => outcome.missed));

  return {
    pulls: pulls.length,
    reviews: reviews.length,
    tooBig: runs.filter(({ status }) => status === "rejected").length,
    failed: runs.filter(({ status }) => status === "failed").length,
    score: findAverage(pulls.flatMap(({ score }) => score ?? [])),
    findings: findings.length,
    proven: findShare(proven.length, findings.length),
    fixed,
    declined,
    missed,
    right: findShare(fixed, fixed + declined),
    found: findShare(fixed, fixed + missed),
    minutes: findAverage(reviewUsages.map(({ seconds }) => seconds / 60)),
    cost: sum(usages.map(({ cost }) => cost)),
    tokens: sum(usages.map(({ inputTokens, outputTokens }) => inputTokens + outputTokens)),
  };
}

export function listPulls(runs: RunMetrics[]): ReviewedPull[] {
  const newestFirst = runs.toSorted((a, b) => b.finishedAt.localeCompare(a.finishedAt));
  const byPull = Map.groupBy(newestFirst, ({ repository, number }) => `${repository}#${number}`);

  return [...byPull.values()].flatMap((pullRuns) => {
    const [last] = pullRuns;

    return last === undefined
      ? []
      : {
          repository: last.repository,
          number: last.number,
          title: last.title,
          score: pullRuns.find(({ score }) => score !== null)?.score ?? null,
          reviews: pullRuns.filter(isReview).length,
          findings: pullRuns.flatMap((run) => run.findings).length,
          cost: sum(pullRuns.map(({ usage }) => usage?.cost ?? 0)),
          finishedAt: last.finishedAt,
        };
  });
}

function isReview({ mode }: RunMetrics): boolean {
  return mode === "review";
}

function sum(values: number[]): number {
  return values.reduce((total, value) => total + value, 0);
}

function findAverage(values: number[]): number | null {
  return values.length === 0 ? null : sum(values) / values.length;
}

function findShare(part: number, whole: number): number | null {
  return whole === 0 ? null : part / whole;
}
