const MINUTE = 60 * 1000;

const UNITS = [
  { name: "d", length: 24 * 60 * MINUTE },
  { name: "h", length: 60 * MINUTE },
  { name: "m", length: MINUTE },
];

export function formatMoney(value: number): string {
  return `$${value.toFixed(2)}`;
}

export function formatShare(value: number): string {
  return `${Math.round(value * 100)}%`;
}

export function formatDay(date: Date): string {
  return date.toLocaleDateString("en", { month: "short", day: "numeric" });
}

export function formatDate(day: string): string {
  return new Date(day).toLocaleDateString("en", { dateStyle: "medium", timeZone: "UTC" });
}

export function formatCount(count: number, name: string): string {
  return `${count} ${name}${count === 1 ? "" : "s"}`;
}

export function formatDuration(seconds: number): string {
  return seconds < 60 ? `${Math.round(seconds)} s` : `${(seconds / 60).toFixed(1)} min`;
}

export function formatWait(seconds: number): string {
  const hours = seconds / 3600;

  if (hours < 1) {
    return formatDuration(seconds);
  }

  return hours < 48 ? `${hours.toFixed(1)} hours` : `${(hours / 24).toFixed(1)} days`;
}

export function formatAge(time: string): string {
  const age = Date.now() - Date.parse(time);
  const unit = UNITS.find(({ length }) => age >= length);
  return unit === undefined ? "just now" : `${Math.floor(age / unit.length)}${unit.name} ago`;
}

export function shortenName(name: string): string {
  return name.split("/")[1] ?? name;
}
