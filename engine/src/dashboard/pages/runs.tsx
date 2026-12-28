import { Tabs } from "@base-ui/react/tabs";
import {
  ArrowUpRightIcon,
  ChatCircleIcon,
  CircleNotchIcon,
  GraduationCapIcon,
} from "@phosphor-icons/react";
import type { PastRun } from "../../server/dashboard-data.ts";
import { PeriodChoice, useChangeSearch } from "@/components/filters";
import { LongList } from "@/components/long-list";
import { PageHead } from "@/components/page-head";
import { Cell, ROW, RowContent } from "@/components/row";
import { StatusIcon } from "@/components/status-icon";
import { TabList } from "@/components/tab-list";
import { useDashboard, useShortName } from "@/lib/dashboard";
import { formatAge, formatDuration, formatMoney } from "@/lib/format";
import { isWithin } from "@/lib/period";
import { toPullName, toTone } from "@/lib/pulls";
import { useRunAddress } from "@/lib/roles";
import { describeActive, describeMode, describeResult, describeRun } from "@/lib/runs";
import { usePageSearch, usePeriod, useRepository } from "@/lib/search";

const TABS = [
  { value: "all", name: "All", modes: ["review", "reply", "learn", "rejected"] },
  { value: "review", name: "Reviews", modes: ["review", "rejected"] },
  { value: "reply", name: "Answers", modes: ["reply"] },
  { value: "learn", name: "After a merge", modes: ["learn"] },
];

type InRepository = { repository: string };

export function RunsPage() {
  const shortenName = useShortName();
  const data = useDashboard();
  const period = usePeriod();
  const selected = useRepository();
  const change = useChangeSearch();
  const { show } = usePageSearch();
  const toAddress = useRunAddress();

  const isSelected = ({ repository }: InRepository) => {
    return selected === undefined || repository === selected;
  };

  const active = data.activeRuns.filter(isSelected);

  const runs = data.runs
    .filter((run) => isSelected(run) && isWithin(run.finishedAt, period))
    .toSorted((a, b) => b.finishedAt.localeCompare(a.finishedAt));

  const tabs = TABS.map((tab) => ({
    ...tab,
    runs: runs.filter(({ mode }) => tab.modes.includes(mode)),
  }));

  return (
    <>
      <PageHead title="Runs">
        <PeriodChoice />
      </PageHead>
      <Tabs.Root
        value={TABS.find(({ value }) => value === show)?.value ?? "all"}
        onValueChange={(value) => change({ show: value })}
      >
        <TabList label="Kind" tabs={tabs.map((tab) => ({ ...tab, count: tab.runs.length }))} />
        {tabs.map((tab) => {
          return (
            <Tabs.Panel key={tab.value} value={tab.value} className="pt-1.5 outline-offset-4">
              {tab.value === "all" && active.length > 0 && (
                <ul className="-mx-3">
                  {active.map((run) => {
                    return (
                      <li key={run.address}>
                        <a href={toAddress(run)} className={ROW}>
                          <RowContent
                            icon={<CircleNotchIcon aria-hidden className="size-4.5 animate-spin" />}
                            iconHint={`${describeActive(run)} now`}
                            name={shortenName(toPullName(run))}
                            title={`${describeActive(run)} now`}
                            mark={<ArrowUpRightIcon />}
                          >
                            {null}
                          </RowContent>
                        </a>
                      </li>
                    );
                  })}
                </ul>
              )}
              <LongList
                items={tab.runs.map((run) => {
                  return <RunRow key={run.address} run={run} />;
                })}
                empty="No runs in these days."
              />
            </Tabs.Panel>
          );
        })}
      </Tabs.Root>
    </>
  );
}

type RunRowProps = { run: PastRun };

function RunRow({ run }: RunRowProps) {
  const shortenName = useShortName();
  const { title, usage, finishedAt } = run;
  const toAddress = useRunAddress();

  return (
    <li>
      <a href={toAddress(run)} className={ROW}>
        <RowContent
          icon={<RunIcon run={run} />}
          iconHint={describeRun(run)}
          name={shortenName(toPullName(run))}
          title={title}
          mark={<ArrowUpRightIcon />}
        >
          <Cell>{describeResult(run) || describeMode(run)}</Cell>
          <Cell className="w-16 text-right max-lg:hidden">
            {usage !== null && formatDuration(usage.seconds)}
          </Cell>
          <Cell className="w-12 text-right max-lg:hidden">
            {usage !== null && formatMoney(usage.cost)}
          </Cell>
          <Cell className="w-14 text-right">{formatAge(finishedAt)}</Cell>
        </RowContent>
      </a>
    </li>
  );
}

type RunIconProps = { run: PastRun };

function RunIcon({ run }: RunIconProps) {
  const { mode, score } = run;

  switch (mode) {
    case "reply":
      return <ChatCircleIcon aria-label="Answer" className="size-4.5 text-subtle" />;
    case "learn":
      return <GraduationCapIcon aria-label="After a merge" className="size-4.5 text-subtle" />;
    default:
      return <StatusIcon tone={toTone(score)} />;
  }
}
