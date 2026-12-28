import {
  ArrowsClockwiseIcon,
  ArrowUpRightIcon,
  CircleNotchIcon,
  GithubLogoIcon,
} from "@phosphor-icons/react";
import type { ReactNode } from "react";
import { listFindings } from "../../metrics-report/findings.ts";
import { useChangeSearch } from "@/components/filters";
import { FindingItem } from "@/components/finding-item";
import { Button } from "@/components/ui/button";
import { Sheet, SheetTitle } from "@/components/ui/sheet";
import { useDashboard, useShortName } from "@/lib/dashboard";
import { formatAge, formatDuration, formatMoney } from "@/lib/format";
import { describeState, keepPull, listAllPulls, type Pull, toPullName } from "@/lib/pulls";
import { useCan, useRunAddress } from "@/lib/roles";
import { describeActive, describeMode, describeResult } from "@/lib/runs";
import { usePageSearch } from "@/lib/search";

const LINE =
  "group/line flex min-h-10 items-center gap-3 rounded-[0.5625rem] px-3 py-2 transition-colors duration-100 -outline-offset-2 hover:bg-row";

export function PullSheet() {
  const data = useDashboard();
  const { pull: name } = usePageSearch();
  const change = useChangeSearch();
  const pull = listAllPulls(data).find((item) => toPullName(item) === name);

  return (
    <Sheet
      side="right"
      isOpen={pull !== undefined}
      onClose={() => change({ pull: undefined, finding: undefined })}
    >
      {pull !== undefined && <PullDetails pull={pull} />}
    </Sheet>
  );
}

type PullDetailsProps = { pull: Pull };

function PullDetails({ pull }: PullDetailsProps) {
  const shortenName = useShortName();
  const { repository, number, title, author, isOpen } = pull;
  const { runs: allRuns, activeRuns } = useDashboard();
  const can = useCan();
  const toAddress = useRunAddress();
  const name = toPullName(pull);
  const runs = keepPull(allRuns, name).toReversed();
  const findings = listFindings(runs);
  const active = activeRuns.filter((run) => toPullName(run) === name);

  return (
    <div className="px-7 pt-1 pb-10 max-sm:px-5">
      <SheetTitle className="text-xl text-pretty">{title}</SheetTitle>
      <p className="mt-1.5 flex flex-wrap gap-x-3.5 text-muted-foreground">
        <span className="font-mono text-xs leading-5">{shortenName(name)}</span>
        {author !== null && <span>{author}</span>}
        <span>{describeState(pull)}</span>
      </p>
      <div className="mt-5 flex flex-wrap gap-2">
        <Button
          nativeButton={false}
          render={<a href={`https://github.com/${repository}/pull/${number}`} />}
        >
          <GithubLogoIcon />
          Open on GitHub
        </Button>
        {isOpen && can("start reviews", repository) && (
          <Button
            variant="secondary"
            nativeButton={false}
            render={<a href={`/again/${repository}/${number}`} />}
          >
            <ArrowsClockwiseIcon />
            {runs.length === 0 ? "Review" : "Review again"}
          </Button>
        )}
      </div>
      {findings.length > 0 && (
        <Part title="Findings">
          {findings.map((finding) => {
            return <FindingItem key={finding.number} finding={finding} />;
          })}
        </Part>
      )}
      {active.length + runs.length > 0 && (
        <Part title="Runs">
          {active.map((run) => {
            return (
              <li key={run.address}>
                <a href={toAddress(run)} className={LINE}>
                  <CircleNotchIcon aria-hidden className="size-4.5 animate-spin" />
                  <span className="flex-1 text-base">{describeActive(run)} now</span>
                  <LineArrow />
                </a>
              </li>
            );
          })}
          {runs.map((run) => {
            return (
              <li key={run.address}>
                <a href={toAddress(run)} className={LINE}>
                  <span className="flex-1">
                    <span className="block text-base">{describeMode(run)}</span>
                    <span className="text-muted-foreground">{describeResult(run)}</span>
                  </span>
                  <span className="text-right text-muted-foreground">
                    <span className="block">{formatAge(run.finishedAt)}</span>
                    {run.usage !== null && (
                      <span className="text-subtle">
                        {formatDuration(run.usage.seconds)} · {formatMoney(run.usage.cost)}
                      </span>
                    )}
                  </span>
                  <LineArrow />
                </a>
              </li>
            );
          })}
        </Part>
      )}
    </div>
  );
}

type PartProps = { title: string; children: ReactNode };

function Part({ title, children }: PartProps) {
  return (
    <section className="mt-9">
      <h2 className="mb-1.5">{title}</h2>
      <ul className="-mx-3">{children}</ul>
    </section>
  );
}

function LineArrow() {
  return (
    <ArrowUpRightIcon
      aria-hidden
      className="size-3.5 shrink-0 text-subtle transition-colors duration-150 group-hover/line:text-foreground"
    />
  );
}
