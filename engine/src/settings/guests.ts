import { type HomeFiles, isAllowedIn } from "./people.ts";
import type { Person, SettingsFile } from "./settings.ts";

export type GuestLimits = { perPull: number; perHourEach: number; perHour: number; perDay: number };

export type Guest = Person & { lastDay?: string | undefined };

export type Guests = GuestLimits & { people: Guest[] };

export const MOST_GUEST_REVIEWS = 100;

const NO_GUESTS: Guests = { people: [], perPull: 3, perHourEach: 3, perHour: 6, perDay: 10 };

export function findGuests({ guests }: SettingsFile): Guests {
  return { ...NO_GUESTS, ...guests };
}

export function isGuest(person: Person, { appInfo, settings }: HomeFiles): boolean {
  return (
    findGuests(settings).people.some((guest) => guest.id === person.id && !isOver(guest)) &&
    !isAllowedIn(person, { appInfo, settings })
  );
}

export function isOver({ lastDay }: Pick<Guest, "lastDay">): boolean {
  return lastDay !== undefined && !(isDay(lastDay) && toDay(new Date()) <= lastDay);
}

export function isDay(value: unknown): value is string {
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && toDay(date) === value;
}

export function toDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function readGuestLimits(value: unknown): GuestLimits | null {
  const { perPull, perHourEach, perHour, perDay } = Object(value);

  const isValid = [perPull, perHourEach, perHour, perDay].every((limit) => {
    return Number.isInteger(limit) && limit >= 1 && limit <= MOST_GUEST_REVIEWS;
  });

  return isValid ? { perPull, perHourEach, perHour, perDay } : null;
}
