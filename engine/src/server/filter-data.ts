import type { AppInfo } from "../settings/app-info.ts";
import { hasFeature } from "../settings/features.ts";
import { findGuests } from "../settings/guests.ts";
import { type Action, can, type Role } from "../settings/roles.ts";
import type { ActiveRun, HomeData, PastRun } from "./dashboard-data.ts";
import { filterMemories } from "./filter-memories.ts";

type Unfiltered = {
  data: HomeData;
  activeRuns: ActiveRun[];
  login: string;
  isAdmin: boolean;
  roles: Map<string, Role>;
  appInfo: AppInfo;
};

export function filterData({ data, activeRuns, login, isAdmin, roles, appInfo }: Unfiltered) {
  const everywhere = isAdmin ? "admin" : null;
  const { settings, runs, memories } = data;

  return {
    settings: {
      defaults: settings.defaults,
      repositories: filterEntries(settings.repositories, (repository) => {
        return canIn(repository, "change the repository's settings");
      }),
      approved: can(everywhere, "approve people") ? settings.approved : undefined,
      optedIn: can(everywhere, "approve people") ? settings.optedIn : undefined,
      guests:
        hasFeature(appInfo, "guests") && can(everywhere, "approve people")
          ? findGuests(settings)
          : undefined,
    },
    runs: runs
      .filter(({ repository }) => canIn(repository, "see reviews"))
      .map((run) => (canIn(run.repository, "see cost") ? run : { ...run, usage: null }))
      .map((run) => (can(everywhere, "see other people") ? run : hideOthers(run, login))),
    activeRuns: activeRuns.filter(({ repository }) => canIn(repository, "see reviews")),
    memories: filterMemories({ memories, login, everywhere, canIn }),
  };

  function canIn(repository: string, action: Action): boolean {
    return can(everywhere ?? roles.get(repository) ?? null, action);
  }
}

function hideOthers(run: PastRun, login: string): PastRun {
  const { author, startedBy } = run;

  return {
    ...run,
    author: author === login ? author : undefined,
    startedBy: startedBy === login ? startedBy : undefined,
  };
}

function filterEntries<T>(record: Record<string, T>, isVisible: (name: string) => boolean) {
  return Object.fromEntries(Object.entries(record).filter(([name]) => isVisible(name)));
}
