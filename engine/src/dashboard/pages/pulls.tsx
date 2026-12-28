import { TextFilter, useChangeSearch } from "@/components/filters";
import { PageHead } from "@/components/page-head";
import { PULL_TABS, PullTabs } from "@/components/pull-list";
import { useDashboard } from "@/lib/dashboard";
import { listAllPulls, toPullName } from "@/lib/pulls";
import { usePageSearch, useRepository } from "@/lib/search";

export function PullsPage() {
  const data = useDashboard();
  const selected = useRepository();
  const change = useChangeSearch();
  const { show, text = "" } = usePageSearch();
  const words = text.toLowerCase();

  const pulls = listAllPulls(data).filter((pull) => {
    return (
      (selected === undefined || pull.repository === selected) &&
      `${toPullName(pull)} ${pull.title} ${pull.author ?? ""}`.toLowerCase().includes(words)
    );
  });

  return (
    <>
      <PageHead title="Pull requests">
        <TextFilter label="Filter pull requests" />
      </PageHead>
      <PullTabs
        pulls={pulls}
        tabs={PULL_TABS.all}
        value={PULL_TABS.all.find(({ value }) => value === show)?.value ?? "open"}
        onChange={(value) => change({ show: value })}
      />
    </>
  );
}
