import type { PersonSummary } from "../../metrics-report/people.ts";
import { formatMoney } from "@/lib/format";

const COLUMNS = ["PRs", "Reviews", "Findings", "Cost", "Runs started"];

type PeopleTableProps = { people: PersonSummary[] };

export function PeopleTable({ people }: PeopleTableProps) {
  if (people.length === 0) {
    return <p className="text-muted-foreground">Nothing in these days.</p>;
  }

  return (
    <div className="overflow-x-auto">
      <table aria-label="People" className="w-full min-w-140">
        <thead>
          <tr className="border-b text-muted-foreground">
            <th className="py-2 text-left font-normal">Person</th>
            {COLUMNS.map((name) => {
              return (
                <th key={name} className="py-2 pl-4 text-right font-normal">
                  {name}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {people.map(({ login, pulls, reviews, findings, cost, started }) => {
            const cells = [
              pulls,
              reviews,
              findings,
              cost === null ? "–" : formatMoney(cost),
              started,
            ];

            return (
              <tr key={login} className="border-b last:border-0">
                <th className="py-2.5 text-left font-medium">{login}</th>
                {cells.map((cell, index) => {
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
  );
}
