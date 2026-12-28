import { Link } from "@tanstack/react-router";
import type { PastFinding } from "../../metrics-report/findings.ts";
import type { Search } from "@/lib/search";

const SHOWN = 5;

type BusyFilesProps = { findings: PastFinding[] };

export function BusyFiles({ findings }: BusyFilesProps) {
  const files = [...Map.groupBy(findings, ({ path }) => path)]
    .map(([path, found]) => ({ path, count: found.length }))
    .toSorted((a, b) => b.count - a.count)
    .slice(0, SHOWN);

  const highest = files[0]?.count ?? 1;

  return (
    <section>
      <h2 className="mb-2.5">Files with most findings</h2>
      {files.length === 0 && <p className="text-muted-foreground">No findings in these days.</p>}
      <ul>
        {files.map(({ path, count }) => {
          return (
            <li key={path}>
              <Link
                to="/findings"
                search={(current: Search) => ({ ...current, text: path })}
                title={path}
                className="group grid grid-cols-[minmax(0,1fr)_6rem_1.5rem] items-center gap-4 py-1.5"
              >
                <span className="truncate font-mono text-xs leading-5 text-muted-foreground group-hover:text-foreground">
                  {path.split("/").slice(-2).join("/")}
                </span>
                <span aria-hidden>
                  <span
                    className="block h-2 rounded-[0.1875rem] bg-bad"
                    style={{ width: `${(count / highest) * 100}%` }}
                  />
                </span>
                <span className="text-right font-medium">{count}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
