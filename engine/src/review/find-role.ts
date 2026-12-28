import { findChosenRole, isAdmin, isAllowedIn } from "../settings/people.ts";
import { type GitHubAccess, type Role, toRole } from "../settings/roles.ts";
import type { Person } from "../settings/settings.ts";
import { appInfo } from "./app-info.ts";
import type { GitHubRepository } from "./github.ts";
import { settingsFile } from "./settings.ts";

type Permission = GitHubAccess & { user: Person | null };

export function findRole(repository: GitHubRepository, person: Person): Role | null {
  const files = { appInfo, settings: settingsFile };

  if (isAdmin(person, files)) {
    return "admin";
  }

  if (!isAllowedIn(person, files)) {
    return null;
  }

  const permission = repository.find<Permission>(`collaborators/${person.login}/permission`);

  const gitHubRole = permission?.user?.id === person.id ? toRole(permission) : null;

  return findChosenRole({
    person,
    settings: settingsFile,
    repository: repository.name,
    gitHubRole,
  });
}
