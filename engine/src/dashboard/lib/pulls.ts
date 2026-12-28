import { listPulls } from "../../metrics-report/summary.ts";
import { listFindings } from "../../metrics-report/findings.ts";
import type { RunMetrics, Severity } from "../../review/run-metrics.ts";
import { toVerdict } from "../../review/verdict.ts";
import type { DashboardData } from "../../server/dashboard-data.ts";
import { isReviewing } from "@/lib/runs";

export type Tone = "good" | "fair" | "bad" | "none";

export type Pull = {
  repository: string;
  number: number;
  title: string;
  author: string | null;
  score: number | null;
  blocker: string | null;
  updatedAt: string;
  isOpen: boolean;
  isActive: boolean;
  isChanged: boolean;
  isDraft: boolean;
  isFork: boolean;
};

type PullData = Pick<DashboardData, "openPulls" | "activeRuns"> & { runs: RunMetrics[] };

export const LEVELS: Severity[] = ["major", "moderate", "nitpick"];

const ORDER: Tone[] = ["bad", "fair", "none", "good"];

export function listAllPulls({ runs, openPulls, activeRuns }: PullData): Pull[] {
  const active = new Set(activeRuns.filter(isReviewing).map(toPullName));
  const reviewed = new Map(listPulls(runs).map((pull) => [toPullName(pull), pull]));

  const open = openPulls.map((pull) => {
    const name = toPullName(pull);
    const review = reviewed.get(name);
    reviewed.delete(name);

    return {
      ...pull,
      score: review?.score ?? null,
      blocker: findBlocker(keepPull(runs, name)),
      updatedAt: review?.finishedAt ?? pull.openedAt,
      isOpen: true,
      isActive: active.has(name),
      isChanged: isChanged(pull.sha, keepPull(runs, name)),
    };
  });

  const closed = [...reviewed.values()].map((pull) => ({
    ...pull,
    author: null,
    blocker: null,
    updatedAt: pull.finishedAt,
    isOpen: false,
    isActive: active.has(toPullName(pull)),
    isChanged: false,
    isDraft: false,
    isFork: false,
  }));

  return [...open.toSorted(compareUrgency), ...closed];
}

export function findTone({ score, isChanged }: Pick<Pull, "score" | "isChanged">): Tone {
  return isChanged ? "none" : toTone(score);
}

export function toTone(score: number | null): Tone {
  if (score === null) {
    return "none";
  }

  return score >= 4 ? "good" : score === 3 ? "fair" : "bad";
}

export function describeState(pull: Pull): string {
  if (pull.isActive) {
    return "Reviewing now";
  }

  if (pull.isChanged) {
    return "New commits since the review";
  }

  if (pull.score !== null) {
    return toVerdict(pull.score);
  }

  return pull.isFork
    ? "From a fork, reviewed when you ask"
    : pull.isDraft
      ? "Draft, not reviewed"
      : "Not reviewed";
}

type PullName = { repository: string; number: number };

export function toPullName({ repository, number }: PullName): string {
  return `${repository}#${number}`;
}

export function keepPull<T extends RunMetrics>(runs: T[], name: string): T[] {
  return runs
    .filter((run) => toPullName(run) === name)
    .toSorted((a, b) => a.finishedAt.localeCompare(b.finishedAt));
}

function findBlocker(runs: RunMetrics[]): string | null {
  const open = listFindings(runs).filter(({ resolvedAt }) => resolvedAt === null);
  const worst = LEVELS.flatMap((level) => open.filter(({ severity }) => severity === level));
  return worst[0]?.title ?? null;
}

function isChanged(sha: string, runs: RunMetrics[]): boolean {
  const last = runs.findLast(({ score }) => score !== null);
  return last !== undefined && last.sha !== sha;
}

function compareUrgency(a: Pull, b: Pull): number {
  return (
    Number(b.isActive) - Number(a.isActive) ||
    ORDER.indexOf(findTone(a)) - ORDER.indexOf(findTone(b)) ||
    b.updatedAt.localeCompare(a.updatedAt)
  );
}
