import { type HomeFiles, isAllowedIn } from "./people.ts";
import type { Person, SettingsFile } from "./settings.ts";

export type GuestLimits = { perPull: number; perHourEach: number; perHour: number };

export type Guests = GuestLimits & { people: Person[] };

const NO_GUESTS: Guests = { people: [], perPull: 3, perHourEach: 3, perHour: 6 };

export function findGuests({ guests }: SettingsFile): Guests {
  return { ...NO_GUESTS, ...guests };
}

export function isGuest(person: Person, { appInfo, settings }: HomeFiles): boolean {
  return (
    findGuests(settings).people.some(({ id }) => id === person.id) &&
    !isAllowedIn(person, { appInfo, settings })
  );
}
