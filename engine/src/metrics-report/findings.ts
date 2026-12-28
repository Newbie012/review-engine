import type { RunMetrics, SentFinding } from "../review/run-metrics.ts";

export type PastFinding = SentFinding & {
  repository: string;
  pull: number;
  pullTitle: string;
  foundAt: string;
  resolvedAt: string | null;
};

export function listFindings(runs: RunMetrics[]): PastFinding[] {
  const resolvedAt = new Map(
    runs.flatMap((run) => run.resolved.map((number) => [toKey(run, number), run.finishedAt])),
  );

  return runs
    .toSorted((a, b) => b.finishedAt.localeCompare(a.finishedAt))
    .flatMap((run) => {
      return run.findings.map((finding) => ({
        ...finding,
        repository: run.repository,
        pull: run.number,
        pullTitle: run.title,
        foundAt: run.finishedAt,
        resolvedAt: resolvedAt.get(toKey(run, finding.number)) ?? null,
      }));
    });
}

function toKey({ repository, number }: RunMetrics, finding: number): string {
  return `${repository}#${number}/${finding}`;
}
