import type { AppInfo } from "./app-info.ts";
import type { Role } from "./roles.ts";
import type { Approval, Person, SettingsFile } from "./settings.ts";

export type HomeFiles = { appInfo: AppInfo; settings: SettingsFile };

type RepositoryAccess = {
  person: Person;
  settings: SettingsFile;
  repository: string;
  gitHubRole: Role | null;
};

export function isAllowedIn(person: Person, { appInfo, settings }: HomeFiles): boolean {
  return isAdmin(person, { appInfo, settings }) || findApproval(person, settings) !== undefined;
}

export function isOptedIn(person: Person, { optedIn = [] }: SettingsFile): boolean {
  return optedIn.some(({ id }) => id === person.id);
}

export function isAdmin(person: Person, { appInfo, settings }: HomeFiles): boolean {
  return appInfo.admins.includes(person.login) || findApproval(person, settings)?.role === "admin";
}

export function findChosenRole({
  person,
  settings,
  repository,
  gitHubRole,
}: RepositoryAccess): Role | null {
  if (gitHubRole === null) {
    return null;
  }

  const approval = findApproval(person, settings);
  return approval?.repositoryRoles?.[repository] ?? approval?.role ?? gitHubRole;
}

function findApproval(person: Person, { approved = [] }: SettingsFile): Approval | undefined {
  return approved.find(({ id }) => id === person.id);
}

export function listAdmins({ appInfo, settings }: HomeFiles): string[] {
  const { approved = [] } = settings;
  const chosen = approved.filter(({ role }) => role === "admin").map(({ login }) => login);
  return [...new Set([...appInfo.admins, ...chosen])];
}
