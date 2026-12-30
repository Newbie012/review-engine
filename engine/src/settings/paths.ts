export const APP_INFO = "app.json";
export const SETTINGS = "settings.json";
export const GUEST_REVIEWS = "guest-reviews.json";
export const MEMORY = "memory";
export const METRICS = "metrics";
export const PREPARATION = ".github/prepare-review/action.yml";
export const REPORT = "METRICS.md";

type Run = { repository: string; number: string; run: string };

export function toMemoryPath(name: string): string {
  return `${MEMORY}/${name}.md`;
}

export function toMetricsPath({ repository, number, run }: Run): string {
  return `${METRICS}/${repository}/${number}/${run}.json`;
}
