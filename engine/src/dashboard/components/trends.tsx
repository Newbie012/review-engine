import { Tabs } from "@base-ui/react/tabs";
import { cn } from "cn";
import { useState } from "react";
import { PeriodChoice } from "@/components/filters";
import { TabList } from "@/components/tab-list";
import { type Figure, sum } from "@/lib/figures";
import { formatDay } from "@/lib/format";
import type { Period, Span } from "@/lib/period";

const DAY_NAMES = 6;

type TrendsProps = { figures: Figure[]; period: Period };

export function Trends({ figures, period }: TrendsProps) {
  return (
    <section>
      <div className="flex items-center justify-between">
        <h2>Trends</h2>
        <div className="-mr-2.5">
          <PeriodChoice />
        </div>
      </div>
      <Tabs.Root defaultValue={figures[0]?.name} className="mt-1.5">
        <TabList
          label="Figures"
          tabs={figures.map(({ name, value }) => ({ name, value: name, count: value }))}
        />
        {figures.map((figure) => {
          return (
            <Tabs.Panel key={figure.name} value={figure.name} className="pt-4 outline-offset-4">
              <Bars figure={figure} period={period} />
            </Tabs.Panel>
          );
        })}
      </Tabs.Root>
    </section>
  );
}

type BarsProps = { figure: Figure; period: Period };

function Bars({ figure, period }: BarsProps) {
  const [active, setActive] = useState<number | null>(null);
  const { name, series, format } = figure;
  const { parts } = period;
  const totals = parts.map((_, index) => sum(series.map(({ values }) => values[index] ?? 0)));
  const highest = Math.max(...totals, Number.EPSILON);
  const every = Math.ceil(parts.length / DAY_NAMES);

  return (
    <figure>
      <Readout figure={figure} period={period} active={active} />
      <div aria-hidden className="-mx-0.5 flex" onMouseLeave={() => setActive(null)}>
        {parts.map(({ start }, index) => {
          return (
            <div
              key={start.toISOString()}
              className={cn(
                "min-w-0 flex-1 px-0.5 transition-opacity duration-150",
                active !== null && active !== index && "opacity-50",
              )}
              onMouseEnter={() => setActive(index)}
              onTouchStart={() => setActive(index)}
            >
              <div className="flex h-24 items-end">
                <div
                  className={cn(
                    "flex w-full flex-col-reverse gap-px overflow-hidden rounded-[0.1875rem]",
                    totals[index] === 0 && "bg-muted",
                  )}
                  style={{ height: `max(2px, ${(Number(totals[index]) / highest) * 100}%)` }}
                >
                  {series.map(({ name: seriesName, color, values }) => {
                    return Number(values[index]) === 0 ? null : (
                      <div
                        key={seriesName}
                        className="basis-0"
                        style={{ background: color, flexGrow: values[index] }}
                      />
                    );
                  })}
                </div>
              </div>
              <div className="flex h-6 justify-center pt-2 font-mono text-[0.6875rem] leading-4 whitespace-nowrap text-subtle">
                {(parts.length - 1 - index) % every === 0 && formatDay(start)}
              </div>
            </div>
          );
        })}
      </div>
      <table className="sr-only">
        <caption>{name}</caption>
        <thead>
          <tr>
            <th>From</th>
            {series.map((item) => {
              return <th key={item.name}>{item.name}</th>;
            })}
          </tr>
        </thead>
        <tbody>
          {parts.map(({ start }, index) => {
            return (
              <tr key={start.toISOString()}>
                <th>{formatDay(start)}</th>
                {series.map((item) => {
                  return <td key={item.name}>{format(item.values[index] ?? 0)}</td>;
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
    </figure>
  );
}

type ReadoutProps = { figure: Figure; period: Period; active: number | null };

function Readout({ figure, period, active }: ReadoutProps) {
  const { series, format, note, change } = figure;
  const part = active === null ? undefined : period.parts[active];
  const isSplit = series.length > 1;

  const values = series
    .map((item) => ({ ...item, value: active === null ? sum(item.values) : item.values[active] }))
    .filter(({ value }) => Number(value) > 0);

  return (
    <figcaption className="mb-3 flex min-h-5 flex-wrap items-center gap-x-4 gap-y-1 text-muted-foreground">
      <span className="min-w-26">
        {part === undefined ? `Last ${period.days} days` : describePart(part)}
      </span>
      {(isSplit || part !== undefined) &&
        values.map(({ name, color, value }) => {
          return (
            <span key={name} className="flex items-center gap-1.75">
              <span
                aria-hidden
                className="size-2 rounded-[0.125rem]"
                style={{ background: color }}
              />
              {name}
              <span className="font-medium text-foreground">{format(value ?? 0)}</span>
            </span>
          );
        })}
      {part !== undefined && values.length === 0 && <span>Nothing</span>}
      {part === undefined && (
        <span className="text-subtle">
          {[note, change === null ? null : `${change} compared to the ${period.days} days before`]
            .filter((text) => text !== null)
            .join(", ")}
        </span>
      )}
    </figcaption>
  );
}

function describePart({ start, end }: Span): string {
  const lastDay = new Date(end.getTime() - 1);
  const isWeek = lastDay.getDate() !== start.getDate();
  return isWeek ? `${formatDay(start)} – ${formatDay(lastDay)}` : formatDay(start);
}
