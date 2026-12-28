import { CaretRightIcon } from "@phosphor-icons/react";
import { Link } from "@tanstack/react-router";
import type { PastFinding } from "../../metrics-report/findings.ts";
import { Hint } from "@/components/hint";
import { InlineMarkdown } from "@/components/markdown";
import { Cell, ROW, RowContent } from "@/components/row";
import { describeSeverity, SeverityIcon } from "@/components/severity-icon";
import { useShortName } from "@/lib/dashboard";
import { formatAge } from "@/lib/format";
import type { Search } from "@/lib/search";

export type FindingState = "Open" | "Resolved" | "Left open";

const STATES: Record<FindingState, string> = {
  Open: "Not fixed yet, and the PR is open",
  Resolved: "Fixed or declined",
  "Left open": "The PR was closed without an answer to this",
};

export type ShownFinding = PastFinding & { state: FindingState };

type FindingRowProps = { finding: ShownFinding };

export function FindingRow({ finding }: FindingRowProps) {
  const shortenName = useShortName();
  const { severity, title, path, line, repository, pull, proof, state, foundAt } = finding;

  return (
    <li>
      <Link
        to="."
        search={(current: Search) => ({ ...current, ...toFindingSearch(finding) })}
        className={ROW}
      >
        <RowContent
          icon={<SeverityIcon severity={severity} />}
          iconHint={describeSeverity(severity)}
          name={shortenName(`${repository}#${pull}`)}
          title={
            <span title={title}>
              <InlineMarkdown text={title} />
            </span>
          }
          mark={<CaretRightIcon />}
        >
          <Cell className="w-44 font-mono text-xs max-xl:hidden">
            <span title={`${path}:${line}`}>
              {path.split("/").at(-1)}:{line}
            </span>
          </Cell>
          <Cell className="w-20">
            {proof !== "" && (
              <Hint text="A test or a command shows it">
                <span>Reproduced</span>
              </Hint>
            )}
          </Cell>
          <Cell className="w-16">
            <Hint text={STATES[state]}>
              <span>{state}</span>
            </Hint>
          </Cell>
          <Cell className="w-14 text-right">{formatAge(foundAt)}</Cell>
        </RowContent>
      </Link>
    </li>
  );
}

export function toFindingSearch({ repository, pull, number }: PastFinding): Search {
  return { pull: `${repository}#${pull}`, finding: number };
}

export function toAddress({ repository, pull, commentId }: PastFinding): string {
  const address = `https://github.com/${repository}/pull/${pull}`;
  return commentId === null ? address : `${address}#discussion_r${commentId}`;
}
