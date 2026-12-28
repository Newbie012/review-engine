import { describe, expect, it } from "vitest";
import { type Action, can, type Role, toRole } from "../roles.ts";

const allowed = {
  viewer: ["see reviews"],
  developer: ["start reviews", "talk to the reviewer"],
  manager: [
    "see cost",
    "change the repository's settings",
    "change the repository's memory",
    "teach the repository's rules",
  ],
  admin: [
    "change the default settings",
    "change the shared memory",
    "see everyone's memory",
    "see other people",
    "approve people",
  ],
} satisfies Record<Role, Action[]>;

const roles: Role[] = ["viewer", "developer", "manager", "admin"];
const actions = roles.flatMap((role) => allowed[role]);

describe("what a role can do", () => {
  it.each(roles)("should be its own part and that of the roles below it: %s", (role) => {
    // ACT
    const possible = actions.filter((action) => can(role, action));

    // ASSERT
    const expected = roles.slice(0, roles.indexOf(role) + 1).flatMap((lower) => allowed[lower]);
    expect(possible).toEqual(expected);
  });

  it("should be nothing without a role", () => {
    // ACT
    const possible = actions.filter((action) => can(null, action));

    // ASSERT
    expect(possible).toEqual([]);
  });
});

describe("role on GitHub", () => {
  it.each([
    { permission: "admin", role_name: "admin", role: "manager" },
    { permission: "write", role_name: "maintain", role: "manager" },
    { permission: "write", role_name: "write", role: "developer" },
    { permission: "write", role_name: "release-helper", role: "developer" },
    { permission: "read", role_name: "triage", role: "viewer" },
    { permission: "read", role_name: "read", role: "viewer" },
    { permission: "none", role_name: "", role: null },
    { permission: "something-new", role_name: "something-new", role: null },
  ])("should make $role of $role_name with $permission", ({ role, ...access }) => {
    // ACT
    const found = toRole(access);

    // ASSERT
    expect(found).toBe(role);
  });
});
