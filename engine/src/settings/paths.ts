export const APP_INFO = "app.json";
export const SETTINGS = "settings.json";
export const MEMORY = "memory";
export const METRICS = "metrics";
export const PREPARE = "prepare";
export const REPORT = "METRICS.md";

type Run = { repository: string; number: string; run: string };

export function toMemoryPath(name: string): string {
  return `${MEMORY}/${name}.md`;
}

export function toMetricsPath({ repository, number, run }: Run): string {
  return `${METRICS}/${repository}/${number}/${run}.json`;
}

export function toPreparationPath(repository: string): string {
  return `${PREPARE}/${repository}/action.yml`;
}
