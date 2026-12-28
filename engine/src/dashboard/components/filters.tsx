import {
  CalendarBlankIcon,
  CellSignalHighIcon,
  FunnelSimpleIcon,
  NotebookIcon,
} from "@phosphor-icons/react";
import { useNavigate } from "@tanstack/react-router";
import { Choice } from "@/components/choice";
import { SEVERITIES } from "@/components/severity-icon";
import { Input } from "@/components/ui/input";
import { useDashboard, useShortName } from "@/lib/dashboard";
import { CONTRIBUTORS, ORGANIZATION } from "@/lib/memory";
import { PERIODS } from "@/lib/period";
import { LEVELS } from "@/lib/pulls";
import { useMemoryNames } from "@/lib/roles";
import { type Search, usePageSearch, usePeriod, useRepository } from "@/lib/search";

export function RepositoryChoice() {
  const shortenName = useShortName();
  const { repositories } = useDashboard();
  const change = useChangeSearch();

  return (
    <Choice
      label="Repository"
      value={useRepository() ?? null}
      options={[
        { value: null, label: "All repositories" },
        ...repositories.map((value) => ({ value, label: shortenName(value) })),
      ]}
      onChange={(repository) => change({ repository: repository ?? undefined, memory: undefined })}
    />
  );
}

type MemoryChoiceProps = { value: string };

export function MemoryChoice({ value }: MemoryChoiceProps) {
  const shortenName = useShortName();
  const { repositories } = useDashboard();
  const change = useChangeSearch();

  return (
    <Choice
      label="Rules for"
      icon={NotebookIcon}
      value={value}
      options={useMemoryNames().map((name) => ({
        value: name,
        label: toMemoryLabel(name, shortenName),
      }))}
      onChange={(name) => {
        return change(
          repositories.includes(name) ? { repository: name, memory: undefined } : { memory: name },
        );
      }}
    />
  );
}

function toMemoryLabel(name: string, shortenName: (name: string) => string): string {
  if (name === ORGANIZATION) {
    return "Organization";
  }

  return name.startsWith(CONTRIBUTORS) ? `@${name.slice(CONTRIBUTORS.length)}` : shortenName(name);
}

export function PeriodChoice() {
  const change = useChangeSearch();

  return (
    <Choice
      label="Period"
      icon={CalendarBlankIcon}
      value={usePeriod().days}
      options={PERIODS.map((value) => ({ value, label: `Last ${value} days` }))}
      onChange={(days) => change({ days })}
    />
  );
}

export function SeverityChoice() {
  const { severity } = usePageSearch();
  const change = useChangeSearch();

  return (
    <Choice
      label="Severity"
      icon={CellSignalHighIcon}
      value={LEVELS.find((level) => level === severity) ?? null}
      options={[
        { value: null, label: "Any severity" },
        ...LEVELS.map((value) => ({ value, label: SEVERITIES[value].name })),
      ]}
      onChange={(level) => change({ severity: level ?? undefined })}
    />
  );
}

type TextFilterProps = { label: string };

export function TextFilter({ label }: TextFilterProps) {
  const { text = "" } = usePageSearch();
  const change = useChangeSearch();

  return (
    <label className="relative block w-52 max-sm:w-full">
      <FunnelSimpleIcon
        aria-hidden
        className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
      />
      <Input
        type="search"
        aria-label={label}
        placeholder="Filter"
        value={text}
        className="h-8.5 pl-8.5"
        onChange={({ target }) => change({ text: target.value || undefined })}
      />
    </label>
  );
}

export function useChangeSearch(): (changes: Search) => void {
  const navigate = useNavigate();

  return (changes) => {
    return void navigate({
      to: ".",
      search: (current: Search) => ({ ...current, ...changes }),
      replace: true,
    });
  };
}
