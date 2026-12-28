export type RepositoryRole = "viewer" | "developer" | "manager";

export type Role = RepositoryRole | "admin";

export type GitHubAccess = { permission: string; role_name: string };

const ROLES: Role[] = ["viewer", "developer", "manager", "admin"];

const NEEDED_ROLE = {
  "see reviews": "viewer",
  "start reviews": "developer",
  "talk to the reviewer": "developer",
  "see cost": "manager",
  "change the repository's settings": "manager",
  "change the repository's memory": "manager",
  "teach the repository's rules": "manager",
  "change the default settings": "admin",
  "change the shared memory": "admin",
  "see everyone's memory": "admin",
  "see other people": "admin",
  "approve people": "admin",
} satisfies Record<string, Role>;

export type Action = keyof typeof NEEDED_ROLE;

export function can(role: Role | null, action: Action): boolean {
  return role !== null && ROLES.indexOf(role) >= ROLES.indexOf(NEEDED_ROLE[action]);
}

export function isRole(value: unknown): value is Role {
  return ROLES.some((role) => role === value);
}

export function toRole({ permission, role_name }: GitHubAccess): Role | null {
  if (permission === "admin" || role_name === "maintain") {
    return "manager";
  }

  switch (permission) {
    case "write":
      return "developer";
    case "read":
      return "viewer";
    default:
      return null;
  }
}
