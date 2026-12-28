import type { RunMetrics } from "../review/run-metrics.ts";
import { summarize } from "./summary.ts";

export type Count = { name: string; count: number };

export type Wait = { reviewedAt: string; seconds: number };

export type PersonSummary = {
  login: string;
  pulls: number;
  reviews: number;
  findings: number;
  started: number;
  cost: number | null;
};

const UNKNOWN = "Unknown";

const TRIGGERS: Record<string, string> = {
  review: "A label or a push",
  again: "The button",
  reply: "A comment",
  learn: "A merge",
};

const FAILED_STEPS = { review: "During the review", send: "While sending the result" };

export function countTriggers(runs: RunMetrics[]): Count[] {
  return countBy(runs, ({ trigger = "" }) => TRIGGERS[trigger] ?? UNKNOWN);
}

export function countFailures(runs: RunMetrics[]): Count[] {
  const failed = runs.filter(({ status }) => status === "failed");
  return countBy(failed, ({ failedStep }) => (failedStep ? FAILED_STEPS[failedStep] : UNKNOWN));
}

export function listWaits(runs: RunMetrics[]): Wait[] {
  const scored = runs
    .filter(({ score }) => score !== null)
    .toSorted((a, b) => a.finishedAt.localeCompare(b.finishedAt));

  const first = Map.groupBy(scored, ({ repository, number }) => `${repository}#${number}`);

  return [...first.values()].flatMap(([run]) => {
    return run?.openedAt === undefined
      ? []
      : {
          reviewedAt: run.finishedAt,
          seconds: (Date.parse(run.finishedAt) - Date.parse(run.openedAt)) / 1000,
        };
  });
}

export function findMedian(values: number[]): number | null {
  const sorted = values.toSorted((a, b) => a - b);
  const middle = (sorted.length - 1) / 2;
  const [low, high] = [sorted[Math.floor(middle)], sorted[Math.ceil(middle)]];
  return low === undefined || high === undefined ? null : (low + high) / 2;
}

type PeopleQuestion = { runs: RunMetrics[]; canSeeCost: (repository: string) => boolean };

export function listPeople({ runs, canSeeCost }: PeopleQuestion): PersonSummary[] {
  const logins = new Set(
    runs.flatMap(({ author, startedBy }) => [author ?? [], startedBy ?? []].flat()),
  );

  return [...logins]
    .filter((login) => !login.endsWith("[bot]"))
    .map((login) => {
      const own = runs.filter(({ author }) => author === login);
      const { pulls, reviews, findings, cost } = summarize(own);
      const isCostKnown = own.length > 0 && own.every((run) => canSeeCost(run.repository));

      return {
        login,
        pulls,
        reviews,
        findings,
        started: runs.filter(({ startedBy }) => startedBy === login).length,
        cost: isCostKnown ? cost : null,
      };
    })
    .toSorted((a, b) => b.reviews - a.reviews || a.login.localeCompare(b.login));
}

function countBy(runs: RunMetrics[], toName: (run: RunMetrics) => string): Count[] {
  return [...Map.groupBy(runs, toName)]
    .map(([name, group]) => ({ name, count: group.length }))
    .toSorted(
      (a, b) => Number(a.name === UNKNOWN) - Number(b.name === UNKNOWN) || b.count - a.count,
    );
}
