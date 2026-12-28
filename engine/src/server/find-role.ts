import { type Octokit, RequestError } from "octokit";
import { findChosenRole, type HomeFiles, isAdmin, isAllowedIn } from "../settings/people.ts";
import { type Role, toRole } from "../settings/roles.ts";
import type { Person } from "../settings/settings.ts";

type RoleQuestion = HomeFiles & {
  github: Octokit;
  person: Person;
  repository: string;
};

export async function findRole(question: RoleQuestion): Promise<Role | null> {
  const { person, settings, repository } = question;

  if (isAdmin(person, question)) {
    return "admin";
  }

  if (!isAllowedIn(person, question)) {
    return null;
  }

  const gitHubRole = await findGitHubRole(question);
  return findChosenRole({ person, settings, repository, gitHubRole });
}

async function findGitHubRole({ github, person, repository }: RoleQuestion): Promise<Role | null> {
  const [owner = "", repo = ""] = repository.split("/");

  try {
    const { data } = await github.rest.repos.getCollaboratorPermissionLevel({
      owner,
      repo,
      username: person.login,
    });

    const isSameAccount = data.user?.id === person.id;
    return isSameAccount ? toRole(data) : null;
  } catch (error) {
    if (error instanceof RequestError && error.status === 404) {
      return null;
    }

    throw error;
  }
}
