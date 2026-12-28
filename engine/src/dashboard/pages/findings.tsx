import { Tabs } from "@base-ui/react/tabs";
import { listFindings, type PastFinding } from "../../metrics-report/findings.ts";
import { PeriodChoice, SeverityChoice, TextFilter, useChangeSearch } from "@/components/filters";
import { FindingRow, type FindingState, type ShownFinding } from "@/components/finding-list";
import { LongList } from "@/components/long-list";
import { PageHead } from "@/components/page-head";
import { TabList } from "@/components/tab-list";
import { useDashboard } from "@/lib/dashboard";
import { isWithin } from "@/lib/period";
import { toPullName } from "@/lib/pulls";
import { usePageSearch, usePeriod, useRepository } from "@/lib/search";

const STATES: (FindingState | "All")[] = ["All", "Open", "Resolved", "Left open"];

export function FindingsPage() {
  const { runs, openPulls } = useDashboard();
  const period = usePeriod();
  const selected = useRepository();
  const change = useChangeSearch();
  const { show, severity, text = "" } = usePageSearch();
  const words = text.toLowerCase();
  const open = new Set(openPulls.map(toPullName));

  const findings = listFindings(runs)
    .filter((finding) => {
      return (
        isWithin(finding.foundAt, period) &&
        (selected === undefined || finding.repository === selected) &&
        (severity === undefined || finding.severity === severity) &&
        toText(finding).includes(words)
      );
    })
    .map((finding): ShownFinding => ({ ...finding, state: findState(finding, open) }));

  const tabs = STATES.map((state) => ({
    value: state,
    name: state,
    findings: findings.filter((finding) => state === "All" || finding.state === state),
  }));

  return (
    <>
      <PageHead title="Findings">
        <TextFilter label="Filter findings" />
        <SeverityChoice />
        <PeriodChoice />
      </PageHead>
      <Tabs.Root
        value={STATES.find((state) => state === show) ?? "All"}
        onValueChange={(value) => change({ show: value })}
      >
        <TabList label="State" tabs={tabs.map((tab) => ({ ...tab, count: tab.findings.length }))} />
        {tabs.map((tab) => {
          return (
            <Tabs.Panel key={tab.value} value={tab.value} className="pt-1.5 outline-offset-4">
              <LongList
                items={tab.findings.map((finding) => {
                  return (
                    <FindingRow
                      key={`${finding.repository}#${finding.pull}/${finding.number}`}
                      finding={finding}
                    />
                  );
                })}
                empty="No findings here."
              />
            </Tabs.Panel>
          );
        })}
      </Tabs.Root>
    </>
  );
}

function findState({ repository, pull, resolvedAt }: PastFinding, open: Set<string>) {
  if (resolvedAt !== null) {
    return "Resolved";
  }

  return open.has(toPullName({ repository, number: pull })) ? "Open" : "Left open";
}

function toText({ title, path, repository, pull, pullTitle }: PastFinding): string {
  return `${title} ${path} ${repository}#${pull} ${pullTitle}`.toLowerCase();
}
