import {
  type Count,
  countFailures,
  countTriggers,
  findMedian,
  listPeople,
  listWaits,
} from "../../metrics-report/people.ts";
import { PeriodChoice } from "@/components/filters";
import { PageHead } from "@/components/page-head";
import { PeopleTable } from "@/components/people-table";
import { useDashboard } from "@/lib/dashboard";
import { formatCount, formatWait } from "@/lib/format";
import { isWithin } from "@/lib/period";
import { useCan } from "@/lib/roles";
import { usePeriod, useRepository } from "@/lib/search";

export function PeoplePage() {
  const { runs: allRuns } = useDashboard();
  const can = useCan();
  const period = usePeriod();
  const selected = useRepository();
  const inRepository = allRuns.filter(({ repository }) => (selected ?? repository) === repository);
  const runs = inRepository.filter(({ finishedAt }) => isWithin(finishedAt, period));
  const waits = listWaits(inRepository).filter(({ reviewedAt }) => isWithin(reviewedAt, period));
  const wait = findMedian(waits.map(({ seconds }) => seconds));

  return (
    <>
      <PageHead title="People">
        <PeriodChoice />
      </PageHead>
      <div className="grid gap-11 [&>*]:min-w-0">
        <div className="grid gap-x-16 gap-y-11 md:grid-cols-3">
          <section>
            <h2 className="mb-2.5">Time to the first review</h2>
            <p className="text-2xl font-semibold">{wait === null ? "–" : formatWait(wait)}</p>
            <p className="text-pretty text-muted-foreground">
              {wait === null
                ? "Nothing measured yet."
                : `From opening a pull request to its first score.${describeHalf(waits.length)}`}
            </p>
          </section>
          <Counts title="What started a run" counts={countTriggers(runs)} empty="No runs." />
          <Counts title="Runs that failed" counts={countFailures(runs)} empty="None." />
        </div>
        <section>
          <h2 className="mb-2">{can("see other people") ? "Everyone" : "You"}</h2>
          <PeopleTable
            people={listPeople({
              runs,
              canSeeCost: (repository) => can("see cost", repository),
            })}
          />
        </section>
      </div>
    </>
  );
}

function describeHalf(pulls: number): string {
  return pulls === 1 ? "" : ` Half of ${formatCount(pulls, "pull request")} took longer.`;
}

type CountsProps = { title: string; counts: Count[]; empty: string };

function Counts({ title, counts, empty }: CountsProps) {
  return (
    <section>
      <h2 className="mb-2.5">{title}</h2>
      {counts.length === 0 ? (
        <p className="text-muted-foreground">{empty}</p>
      ) : (
        <dl>
          {counts.map(({ name, count }) => {
            return (
              <div key={name} className="flex items-center py-1">
                <dt className="flex-1 text-muted-foreground">{name}</dt>
                <dd className="font-medium">{count}</dd>
              </div>
            );
          })}
        </dl>
      )}
    </section>
  );
}
