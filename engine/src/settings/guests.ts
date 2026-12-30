import { type HomeFiles, isAllowedIn } from "./people.ts";
import type { Person, SettingsFile } from "./settings.ts";

export const UNITS = ["hour", "day", "week", "month"] as const;

export type Unit = (typeof UNITS)[number];

export type Rate = { count: number; unit: Unit };

export type GuestLimits = { perPull: number; perGuest: Rate; together: Rate };

export type GuestTerms = { lastDay?: string | undefined; limit?: Rate | undefined };

export type Guest = Person & GuestTerms;

export type Guests = GuestLimits & { people: Guest[] };

export const MOST_GUEST_REVIEWS = 1000;

const NO_GUESTS: Guests = {
  people: [],
  perPull: 3,
  perGuest: { count: 5, unit: "day" },
  together: { count: 10, unit: "day" },
};

export function findGuests({ guests }: SettingsFile): Guests {
  return { ...NO_GUESTS, ...guests };
}

export function isGuest(person: Person, { appInfo, settings }: HomeFiles): boolean {
  return (
    findGuests(settings).people.some((guest) => guest.id === person.id && !isOver(guest)) &&
    !isAllowedIn(person, { appInfo, settings })
  );
}

export function findLimitsOf(person: Person, settings: SettingsFile): GuestLimits {
  const { people, ...limits } = findGuests(settings);
  const guest = people.find(({ id }) => id === person.id);
  return { ...limits, perGuest: guest?.limit ?? limits.perGuest };
}

export function isOver({ lastDay }: GuestTerms): boolean {
  return lastDay !== undefined && !(isDay(lastDay) && toDay(new Date()) <= lastDay);
}

export function isDay(value: unknown): value is string {
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && toDay(date) === value;
}

export function toDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function readGuestTerms(value: unknown): GuestTerms | null {
  const { lastDay, limit } = Object(value);
  const isValid =
    (lastDay === undefined || isDay(lastDay)) && (limit === undefined || isRate(limit));
  return isValid ? { lastDay, limit } : null;
}

export function readGuestLimits(value: unknown): GuestLimits | null {
  const { perPull, perGuest, together } = Object(value);
  const isValid = isCount(perPull) && isRate(perGuest) && isRate(together);
  return isValid ? { perPull, perGuest, together } : null;
}

export function isRate(value: unknown): value is Rate {
  const { count, unit } = Object(value);
  return isCount(count) && UNITS.includes(unit);
}

export function isCount(value: unknown): value is number {
  return Number.isInteger(value) && Number(value) >= 1 && Number(value) <= MOST_GUEST_REVIEWS;
}
