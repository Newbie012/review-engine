import { Tabs } from "@base-ui/react/tabs";
import { CaretRightIcon } from "@phosphor-icons/react";
import { Link } from "@tanstack/react-router";
import { cn } from "cn";
import { InlineMarkdown } from "@/components/markdown";
import { LongList } from "@/components/long-list";
import { Cell, ROW, RowContent } from "@/components/row";
import { StatusIcon } from "@/components/status-icon";
import { TabList } from "@/components/tab-list";
import { useApp, useShortName } from "@/lib/dashboard";
import { formatAge } from "@/lib/format";
import { describeState, findTone, type Pull, toPullName } from "@/lib/pulls";
import type { Search } from "@/lib/search";

type PullTab = { value: string; name: string; matches: (pull: Pull) => boolean };

const OPEN_TABS: PullTab[] = [
  { value: "open", name: "Open", matches: ({ isOpen }) => isOpen },
  {
    value: "work",
    name: "Needs work",
    matches: (pull) => pull.isOpen && ["bad", "fair"].includes(findTone(pull)),
  },
  {
    value: "good",
    name: "Good to merge",
    matches: (pull) => pull.isOpen && findTone(pull) === "good",
  },
  {
    value: "new",
    name: "Waiting for a review",
    matches: (pull) => pull.isOpen && findTone(pull) === "none",
  },
];

const CLOSED_TAB: PullTab = {
  value: "closed",
  name: "Closed",
  matches: ({ isOpen }) => !isOpen,
};

export const PULL_TABS = {
  open: OPEN_TABS.map((tab) => (tab.value === "open" ? { ...tab, name: "All" } : tab)),
  all: [...OPEN_TABS, CLOSED_TAB],
};

type PullTabsProps = {
  pulls: Pull[];
  tabs: PullTab[];
  value: string;
  onChange: (value: string) => void;
};

export function PullTabs({ pulls, tabs, value, onChange }: PullTabsProps) {
  const app = useApp();

  return (
    <Tabs.Root value={value} onValueChange={onChange}>
      <TabList
        label="State"
        tabs={tabs.map((tab) => ({ ...tab, count: pulls.filter(tab.matches).length }))}
      />
      {tabs.map((tab) => {
        return (
          <Tabs.Panel key={tab.value} value={tab.value} className="pt-1.5 outline-offset-4">
            <LongList
              items={pulls.filter(tab.matches).map((pull) => {
                return <PullRow key={toPullName(pull)} pull={pull} />;
              })}
              empty={
                tab.value === "open"
                  ? `No open pull requests. Tag @${app.name} in one to get a review.`
                  : "None right now."
              }
            />
          </Tabs.Panel>
        );
      })}
    </Tabs.Root>
  );
}

type PullRowProps = { pull: Pull };

function PullRow({ pull }: PullRowProps) {
  const shortenName = useShortName();
  const { title, author, blocker, score, updatedAt, isActive } = pull;
  const tone = findTone(pull);

  return (
    <li>
      <Link
        to="."
        search={(current: Search) => ({ ...current, pull: toPullName(pull) })}
        className={ROW}
      >
        <RowContent
          icon={<StatusIcon tone={tone} isActive={isActive} />}
          iconHint={describeState(pull)}
          name={shortenName(toPullName(pull))}
          title={
            <>
              {title}
              {blocker !== null && (
                <span className="ml-3 text-sm font-normal text-subtle">
                  <InlineMarkdown text={blocker} />
                </span>
              )}
            </>
          }
          mark={<CaretRightIcon />}
        >
          <Cell
            className={cn(
              "text-right max-md:shrink",
              tone === "bad" && !isActive && "text-critical",
            )}
          >
            {describeState(pull)}
          </Cell>
          <Cell className="w-24 max-lg:hidden">{author}</Cell>
          <Cell className="w-8 text-right font-mono text-xs">
            {score === null ? "" : `${score}/5`}
          </Cell>
          <Cell className="w-14 text-right">{formatAge(updatedAt)}</Cell>
        </RowContent>
      </Link>
    </li>
  );
}
