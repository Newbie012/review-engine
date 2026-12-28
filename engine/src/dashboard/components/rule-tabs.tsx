import { Tabs } from "@base-ui/react/tabs";
import { Link } from "@tanstack/react-router";
import { Hint } from "@/components/hint";
import { InlineMarkdown } from "@/components/markdown";
import { TabList } from "@/components/tab-list";
import { useDashboard, useShortName } from "@/lib/dashboard";
import type { MemorySection, Rule } from "@/lib/memory";
import { toPullName } from "@/lib/pulls";
import type { Search } from "@/lib/search";

type RuleTabsProps = { sections: MemorySection[]; repository: string | undefined };

export function RuleTabs({ sections, repository }: RuleTabsProps) {
  return (
    <Tabs.Root defaultValue={sections[0]?.title}>
      <TabList
        label="Parts of the memory"
        tabs={sections.map(({ title, rules }) => ({
          value: title,
          name: title,
          count: rules.length,
        }))}
      />
      {sections.map(({ title, rules }) => {
        return (
          <Tabs.Panel key={title} value={title} className="outline-offset-4">
            <ul className="divide-y">
              {rules.map((rule) => {
                return <RuleRow key={rule.lead} rule={rule} repository={repository} />;
              })}
            </ul>
            {rules.length === 0 && <p className="py-5 text-muted-foreground">No rule matches.</p>}
          </Tabs.Panel>
        );
      })}
    </Tabs.Root>
  );
}

type RuleRowProps = { rule: Rule; repository: string | undefined };

function RuleRow({ rule, repository }: RuleRowProps) {
  const { lead, rest, pulls } = rule;

  return (
    <li className="grid grid-cols-[minmax(0,1fr)_7rem] gap-x-10 gap-y-1.5 py-4 max-sm:grid-cols-1">
      <div className="max-w-[42rem] text-pretty">
        <p className="text-base font-medium">
          <InlineMarkdown text={lead} />
        </p>
        {rest !== "" && (
          <p className="mt-1 text-base text-muted-foreground">
            <InlineMarkdown text={rest} />
          </p>
        )}
      </div>
      <p className="flex flex-wrap content-start gap-x-3 font-mono text-xs leading-5.5 sm:justify-end">
        {pulls
          .map((pull) => (pull.startsWith("#") ? `${repository ?? ""}${pull}` : pull))
          .filter((name) => !name.startsWith("#"))
          .map((name) => {
            return <PullLink key={name} name={name} isShort={repository !== undefined} />;
          })}
      </p>
    </li>
  );
}

const LINK = "text-muted-foreground underline-offset-3 hover:text-foreground hover:underline";

type PullLinkProps = { name: string; isShort: boolean };

function PullLink({ name, isShort }: PullLinkProps) {
  const shortenName = useShortName();
  const known = useDashboard().runs.find((run) => toPullName(run) === name);
  const [repository, number] = name.split("#");
  const text = isShort ? `#${number}` : shortenName(name);

  return known === undefined ? (
    <a href={`https://github.com/${repository}/pull/${number}`} className={LINK}>
      {text}
    </a>
  ) : (
    <Hint text={known.title}>
      <Link to="." search={(current: Search) => ({ ...current, pull: name })} className={LINK}>
        {text}
      </Link>
    </Hint>
  );
}
