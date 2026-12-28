import { useSearch } from "@tanstack/react-router";
import { useDashboard } from "@/lib/dashboard";
import { findPeriod, PERIODS, type Period } from "@/lib/period";

export type Search = {
  repository?: string | undefined;
  days?: number | undefined;
  show?: string | undefined;
  severity?: string | undefined;
  text?: string | undefined;
  memory?: string | undefined;
  pull?: string | undefined;
  finding?: number | undefined;
};

export function readSearch(values: Record<string, unknown>): Search {
  const { repository, days, show, severity, text, memory, pull, finding } = values;

  return {
    ...(typeof repository === "string" && { repository }),
    ...(typeof days === "number" && { days }),
    ...(typeof show === "string" && { show }),
    ...(typeof severity === "string" && { severity }),
    ...(typeof memory === "string" && { memory }),
    ...(typeof pull === "string" && { pull }),
    ...(typeof finding === "number" && { finding }),
    ...(text !== undefined && { text: String(text) }),
  };
}

export function usePageSearch(): Search {
  return useSearch({ from: "__root__" });
}

export function useRepository(): string | undefined {
  const { repository } = usePageSearch();
  return useDashboard().repositories.find((name) => name === repository);
}

export function usePeriod(): Period {
  const { days } = usePageSearch();
  return findPeriod(PERIODS.find((period) => period === days) ?? PERIODS[0], new Date());
}
