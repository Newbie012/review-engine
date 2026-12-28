import { cn } from "cn";
import type { ReactNode } from "react";
import { Hint } from "@/components/hint";

export const ROW =
  "group/row grid min-h-11.5 w-full grid-cols-[1.125rem_8.25rem_minmax(0,1fr)_auto_0.8125rem] items-center gap-x-3 rounded-[0.5625rem] px-3 py-2 text-left transition-colors duration-100 -outline-offset-2 hover:bg-row max-md:grid-cols-[1.125rem_minmax(0,1fr)_0.8125rem]";

type RowContentProps = {
  icon: ReactNode;
  iconHint: string;
  name: string;
  title: ReactNode;
  mark: ReactNode;
  children: ReactNode;
};

export function RowContent({ icon, iconHint, name, title, mark, children }: RowContentProps) {
  return (
    <>
      <Hint text={iconHint}>
        <span className="grid place-items-center max-md:self-start max-md:pt-0.5">{icon}</span>
      </Hint>
      <span title={name} className="truncate font-mono text-xs text-muted-foreground max-md:hidden">
        {name}
      </span>
      <span className="truncate text-base font-medium">{title}</span>
      <span className="flex items-center gap-5 whitespace-nowrap text-muted-foreground max-md:col-start-2 max-md:row-start-2 max-md:gap-3.5 max-md:overflow-hidden">
        <span className="shrink-0 font-mono text-xs md:hidden">{name}</span>
        {children}
      </span>
      <span className="text-subtle transition-[translate,color] duration-150 ease-out group-hover/row:translate-x-0.5 group-hover/row:text-foreground max-md:col-start-3 max-md:row-span-2 max-md:row-start-1 [&>svg]:size-3.5">
        {mark}
      </span>
    </>
  );
}

type CellProps = { className?: string; children: ReactNode };

export function Cell({ className, children }: CellProps) {
  return (
    <span
      className={cn(
        "shrink-0 truncate max-md:empty:hidden max-md:w-auto max-md:text-left",
        className,
      )}
    >
      {children}
    </span>
  );
}
