import { summarize } from "../../metrics-report/summary.ts";
import type { RunMetrics } from "../../review/run-metrics.ts";
import { sum } from "@/lib/figures";

type AfterMergeProps = { runs: RunMetrics[] };

export function AfterMerge({ runs }: AfterMergeProps) {
  const { fixed, declined, missed } = summarize(runs);

  const outcomes = [
    { name: "Fixed", color: "var(--good)", count: fixed },
    { name: "Declined", color: "var(--quiet)", count: declined },
    { name: "Missed, found by others", color: "var(--bad)", count: missed },
  ];

  const total = sum(outcomes.map(({ count }) => count));

  return (
    <section>
      <h2 className="mb-2.5">After the merge</h2>
      {total === 0 ? (
        <p className="text-pretty text-muted-foreground">
          Counts what was fixed, declined or missed in merged pull requests. Nothing yet.
        </p>
      ) : (
        <>
          <div aria-hidden className="mt-1.5 mb-3 flex h-6 gap-0.5">
            {outcomes.map(({ name, color, count }) => {
              return count === 0 ? null : (
                <span
                  key={name}
                  className="rounded-[0.1875rem]"
                  style={{ background: color, flexGrow: count }}
                />
              );
            })}
          </div>
          <dl>
            {outcomes.map(({ name, color, count }) => {
              return (
                <div key={name} className="flex items-center gap-1.75 py-1">
                  <span
                    aria-hidden
                    className="size-2 rounded-[0.125rem]"
                    style={{ background: color }}
                  />
                  <dt className="flex-1 text-muted-foreground">{name}</dt>
                  <dd className="font-medium">{count}</dd>
                </div>
              );
            })}
          </dl>
        </>
      )}
    </section>
  );
}
