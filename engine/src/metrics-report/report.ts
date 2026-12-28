import type { RunMetrics } from "../review/run-metrics.ts";
import { summarize, type Summary } from "./summary.ts";

const COLUMNS = [
  "PRs",
  "Reviews",
  "Too big",
  "Failed",
  "Last score",
  "Findings",
  "Proven",
  "Fixed",
  "Declined",
  "Missed",
  "Right",
  "Found",
  "Minutes",
  "Cost",
  "Cost per PR",
  "Tokens",
];

export function buildReport(runs: RunMetrics[]): string {
  const sorted = runs.toSorted((a, b) => a.finishedAt.localeCompare(b.finishedAt));
  const byRepository = Object.groupBy(sorted, ({ repository }) => repository);
  const byMonth = Object.groupBy(sorted, ({ finishedAt }) => finishedAt.slice(0, 7));

  return `# Review metrics

- **Last score**: the average of each PR's last score.
- **Right**: how many of the reviewer's findings were fixed, not declined.
- **Found**: how many of the fixed problems the reviewer found itself. The others are in **Missed**.
- **Minutes**: the average time of a review.
- **Cost**: what the tokens cost at API prices, also when a subscription pays for them.

## By month

${buildTable("Month", Object.entries(byMonth).toReversed())}

## By repository

${buildTable("Repository", Object.entries(byRepository))}
`;
}

function buildTable(title: string, groups: [name: string, runs: RunMetrics[] | undefined][]) {
  const rows = groups.map(([name, runs = []]) => [name, ...formatSummary(summarize(runs))]);
  const lines = [[title, ...COLUMNS], ["---", ...COLUMNS.map(() => "---:")], ...rows];
  return lines.map((cells) => `| ${cells.join(" | ")} |`).join("\n");
}

function formatSummary(summary: Summary): string[] {
  return [
    String(summary.pulls),
    String(summary.reviews),
    String(summary.tooBig),
    String(summary.failed),
    formatAverage(summary.score),
    String(summary.findings),
    formatShare(summary.proven),
    String(summary.fixed),
    String(summary.declined),
    String(summary.missed),
    formatShare(summary.right),
    formatShare(summary.found),
    formatAverage(summary.minutes),
    `$${summary.cost.toFixed(2)}`,
    `$${(summary.cost / summary.pulls).toFixed(2)}`,
    `${(summary.tokens / 1_000_000).toFixed(2)}M`,
  ];
}

function formatAverage(value: number | null): string {
  return value === null ? "–" : value.toFixed(1);
}

function formatShare(value: number | null): string {
  return value === null ? "–" : `${Math.round(value * 100)}%`;
}
