import { useState } from "react";
import { listFindings } from "../../metrics-report/findings.ts";
import { AfterMerge } from "@/components/after-merge";
import { BusyFiles } from "@/components/busy-files";
import { PageHead } from "@/components/page-head";
import { PULL_TABS, PullTabs } from "@/components/pull-list";
import { RepositoryTable } from "@/components/repository-table";
import { Trends } from "@/components/trends";
import { useDashboard } from "@/lib/dashboard";
import { buildCostFigures, buildFigures } from "@/lib/figures";
import { isWithin } from "@/lib/period";
import { listAllPulls } from "@/lib/pulls";
import { useCan } from "@/lib/roles";
import { usePeriod, useRepository } from "@/lib/search";

type InRepository = { repository: string };

export function OverviewPage() {
  const data = useDashboard();
  const period = usePeriod();
  const selected = useRepository();
  const [tab, setTab] = useState("open");
  const can = useCan();

  const isSelected = ({ repository }: InRepository) => {
    return selected === undefined || repository === selected;
  };

  const allRuns = data.runs.filter(isSelected);
  const runs = allRuns.filter(({ finishedAt }) => isWithin(finishedAt, period));
  const shown = selected === undefined ? Object.keys(data.roles) : [selected];
  const canSeeCost = shown.some((repository) => can("see cost", repository));
  const paidRuns = allRuns.filter(({ repository }) => can("see cost", repository));

  const figures = [
    ...buildFigures(allRuns, period),
    ...(canSeeCost ? buildCostFigures(paidRuns, period) : []),
  ];

  const findings = listFindings(allRuns).filter(({ foundAt }) => isWithin(foundAt, period));

  return (
    <>
      <PageHead title="Overview" />
      <div className="grid gap-11 [&>*]:min-w-0">
        <section>
          <h2 className="mb-1.5">Open pull requests</h2>
          <PullTabs
            pulls={listAllPulls(data).filter(isSelected)}
            tabs={PULL_TABS.open}
            value={tab}
            onChange={setTab}
          />
        </section>
        <Trends figures={figures} period={period} />
        <div className="grid gap-x-16 gap-y-11 md:grid-cols-2">
          <AfterMerge runs={runs} />
          <BusyFiles findings={findings} />
        </div>
        {selected === undefined && (
          <RepositoryTable repositories={data.repositories} runs={runs} findings={findings} />
        )}
      </div>
    </>
  );
}
