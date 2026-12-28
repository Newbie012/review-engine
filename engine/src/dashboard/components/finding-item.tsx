import { ArrowUpRightIcon, CaretDownIcon, CheckIcon } from "@phosphor-icons/react";
import { Link } from "@tanstack/react-router";
import { cn } from "cn";
import { useEffect, useRef } from "react";
import type { PastFinding } from "../../metrics-report/findings.ts";
import { toAddress } from "@/components/finding-list";
import { Hint } from "@/components/hint";
import { InlineMarkdown, Markdown } from "@/components/markdown";
import { describeSeverity, SeverityIcon } from "@/components/severity-icon";
import { Button } from "@/components/ui/button";
import { formatAge } from "@/lib/format";
import { type Search, usePageSearch } from "@/lib/search";

type FindingItemProps = { finding: PastFinding };

export function FindingItem({ finding }: FindingItemProps) {
  const { number, severity, title, resolvedAt } = finding;
  const isOpen = usePageSearch().finding === number;
  const row = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isOpen) {
      row.current?.scrollIntoView({ block: "nearest" });
    }
  }, [isOpen]);

  return (
    <li>
      <div ref={row} className="scroll-my-16">
        <Link
          to="."
          replace
          search={(current: Search) => ({ ...current, finding: isOpen ? undefined : number })}
          aria-expanded={isOpen}
          className="flex min-h-10 items-start gap-3 rounded-[0.5625rem] px-3 py-2 -outline-offset-2 transition-colors duration-100 hover:bg-row"
        >
          <Hint text={describeSeverity(severity)}>
            <span className="shrink-0 pt-0.5">
              <SeverityIcon severity={severity} />
            </span>
          </Hint>
          <span className={cn("flex-1 text-base text-pretty", isOpen && "font-medium")}>
            <InlineMarkdown text={title} />
          </span>
          {resolvedAt !== null && (
            <span className="flex items-center gap-1.5 leading-5.5 text-muted-foreground">
              <CheckIcon aria-hidden className="size-3.5" />
              Resolved
            </span>
          )}
          <CaretDownIcon
            aria-hidden
            className={cn(
              "mt-1 size-3.5 shrink-0 text-subtle transition-transform duration-200 ease-out",
              isOpen && "rotate-180",
            )}
          />
        </Link>
      </div>
      {isOpen && <FindingText finding={finding} />}
    </li>
  );
}

type FindingTextProps = { finding: PastFinding };

function FindingText({ finding }: FindingTextProps) {
  const { path, line, body, proof, rule, foundAt } = finding;

  return (
    <div className="space-y-3.5 pt-1 pr-3 pb-5 pl-10.5 text-base text-muted-foreground max-sm:pl-3">
      <p className="font-mono text-xs leading-5 break-all">
        {path}:{line}
      </p>
      <Markdown text={body} />
      {rule !== "" && (
        <p>
          Asked for in <code className="font-mono text-[0.92em]">{rule}</code>
        </p>
      )}
      {proof !== "" && (
        <>
          <h3 className="font-medium text-foreground">Reproduction</h3>
          <Markdown text={proof} />
        </>
      )}
      <div className="flex items-center gap-3 text-sm">
        <Button variant="secondary" nativeButton={false} render={<a href={toAddress(finding)} />}>
          Open the comment
          <ArrowUpRightIcon />
        </Button>
        <span className="text-subtle">Found {formatAge(foundAt)}</span>
      </div>
    </div>
  );
}
