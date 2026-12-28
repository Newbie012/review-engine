import type { Octokit } from "octokit";
import type { AppInfo } from "../settings/app-info.ts";
import { isOptedIn } from "../settings/people.ts";
import { type Action, can } from "../settings/roles.ts";
import { findSettings, type Person } from "../settings/settings.ts";
import { findRole } from "./find-role.ts";
import type { HomeRepository } from "./home-repository.ts";
import type { Trigger } from "./trigger.ts";

type Question = {
  github: Octokit;
  home: HomeRepository;
  appInfo: AppInfo;
  repository: string;
  trigger: Trigger;
};

export async function isAllowed({
  github,
  home,
  appInfo,
  repository,
  trigger,
}: Question): Promise<boolean> {
  const { kind, askedBy, opened } = trigger;

  if (askedBy === null && opened === null) {
    return true;
  }

  const settings = await home.readSettings();

  const hasRoleFor = async (person: Person, action: Action) => {
    return can(await findRole({ github, person, appInfo, settings, repository }), action);
  };

  if (askedBy !== null) {
    return hasRoleFor(askedBy, kind === "label" ? "start reviews" : "talk to the reviewer");
  }

  if (opened === null) {
    return false;
  }

  const { author, isFork } = opened;
  const { reviewEveryPull } = findSettings(settings, repository);

  if (reviewEveryPull && !isFork) {
    return true;
  }

  return (reviewEveryPull || isOptedIn(author, settings)) && hasRoleFor(author, "start reviews");
}
