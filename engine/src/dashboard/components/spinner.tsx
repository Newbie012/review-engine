import { CircleNotchIcon } from "@phosphor-icons/react";

type SpinnerProps = { label: string };

export function Spinner({ label }: SpinnerProps) {
  return (
    <span role="status" className="text-muted-foreground">
      <CircleNotchIcon aria-hidden className="size-4 animate-spin" />
      <span className="sr-only">{label}</span>
    </span>
  );
}
