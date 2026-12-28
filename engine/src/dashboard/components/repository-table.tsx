import { Link } from "@tanstack/react-router";
import type { PastFinding } from "../../metrics-report/findings.ts";
import { summarize } from "../../metrics-report/summary.ts";
import type { RunMetrics } from "../../review/run-metrics.ts";
import { useShortName } from "@/lib/dashboard";
import { formatDuration, formatMoney, formatShare } from "@/lib/format";
import { useCan } from "@/lib/roles";
import type { Search } from "@/lib/search";

const COLUMNS = ["PRs", "Reviews", "Findings", "Resolved"];
const COST_COLUMNS = ["Time per review", "Cost"];

type RepositoryTableProps = {
  repositories: string[];
  runs: RunMetrics[];
  findings: PastFinding[];
};

export function RepositoryTable({ repositories, runs, findings }: RepositoryTableProps) {
  const shortenName = useShortName();
  const can = useCan();
  const canSeeCost = repositories.some((repository) => can("see cost", repository));
  const columns = canSeeCost ? [...COLUMNS, ...COST_COLUMNS] : COLUMNS;

  return (
    <section>
      <h2 className="mb-2">Repositories</h2>
      <div className="overflow-x-auto">
        <table className="w-full min-w-140">
          <thead>
            <tr className="border-b text-muted-foreground">
              <th className="py-2 text-left font-normal">Repository</th>
              {columns.map((name) => {
                return (
                  <th key={name} className="py-2 pl-4 text-right font-normal">
                    {name}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {repositories.map((repository) => {
              return (
                <tr key={repository} className="border-b last:border-0">
                  <th className="py-2.5 text-left font-medium">
                    <Link
                      to="."
                      search={(current: Search) => ({ ...current, repository })}
                      className="hover:underline hover:underline-offset-3"
                    >
                      {shortenName(repository)}
                    </Link>
                  </th>
                  {[
                    ...listCells(
                      runs.filter((run) => run.repository === repository),
                      findings.filter((finding) => finding.repository === repository),
                    ),
                    ...(canSeeCost
                      ? listCostCells(
                          runs.filter(
                            (run) => run.repository === repository && can("see cost", repository),
                          ),
                        )
                      : []),
                  ].map((cell, index) => {
                    return (
                      <td key={index} className="py-2.5 pl-4 text-right">
                        {cell}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function listCells(runs: RunMetrics[], findings: PastFinding[]): string[] {
  const { pulls, reviews } = summarize(runs);
  const resolved = findings.filter(({ resolvedAt }) => resolvedAt !== null);

  return [
    String(pulls),
    String(reviews),
    String(findings.length),
    findings.length === 0 ? "–" : formatShare(resolved.length / findings.length),
  ];
}

function listCostCells(runs: RunMetrics[]): string[] {
  const { minutes, cost } = summarize(runs);

  return [
    minutes === null ? "–" : formatDuration(minutes * 60),
    runs.length === 0 ? "–" : formatMoney(cost),
  ];
}
