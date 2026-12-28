import {
  CheckCircleIcon,
  CircleDashedIcon,
  CircleNotchIcon,
  type Icon,
  WarningCircleIcon,
  XCircleIcon,
} from "@phosphor-icons/react";
import { cn } from "cn";
import type { Tone } from "@/lib/pulls";

const STATUS: Record<Tone, { icon: Icon; color: string }> = {
  good: { icon: CheckCircleIcon, color: "text-good" },
  fair: { icon: WarningCircleIcon, color: "text-high" },
  bad: { icon: XCircleIcon, color: "text-critical" },
  none: { icon: CircleDashedIcon, color: "text-subtle" },
};

type StatusIconProps = { tone: Tone; isActive?: boolean };

export function StatusIcon({ tone, isActive = false }: StatusIconProps) {
  const { icon: ToneIcon, color } = STATUS[tone];

  return isActive ? (
    <CircleNotchIcon
      aria-label="Reviewing"
      className="size-4.5 animate-spin text-muted-foreground"
    />
  ) : (
    <ToneIcon aria-hidden className={cn("size-4.5", color)} />
  );
}
