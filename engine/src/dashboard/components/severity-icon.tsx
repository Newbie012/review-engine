import {
  CellSignalHighIcon,
  CellSignalMediumIcon,
  type Icon,
  WarningOctagonIcon,
} from "@phosphor-icons/react";
import { cn } from "cn";
import type { Severity } from "../../review/run-metrics.ts";

export const SEVERITIES: Record<
  Severity,
  { name: string; meaning: string; icon: Icon; color: string }
> = {
  major: {
    name: "Major",
    meaning: "A wrong result in a common case",
    icon: WarningOctagonIcon,
    color: "text-critical",
  },
  moderate: {
    name: "Moderate",
    meaning: "A wrong result in a rare case, or a broken rule that matters",
    icon: CellSignalHighIcon,
    color: "text-high",
  },
  nitpick: {
    name: "Nitpick",
    meaning: "Small, and nobody gets a wrong result",
    icon: CellSignalMediumIcon,
    color: "text-subtle",
  },
};

type SeverityIconProps = { severity: Severity };

export function SeverityIcon({ severity }: SeverityIconProps) {
  const { name, icon: LevelIcon, color } = SEVERITIES[severity];
  return <LevelIcon aria-label={name} className={cn("size-4.5", color)} />;
}

export function describeSeverity(severity: Severity): string {
  const { name, meaning } = SEVERITIES[severity];
  return `${name}: ${meaning.toLowerCase()}`;
}
