import { type Octokit, RequestError } from "octokit";
import { PREPARATION } from "../settings/paths.ts";

export async function isPrepared(github: Octokit, repository: string): Promise<boolean> {
  const [owner = "", repo = ""] = repository.split("/");

  try {
    await github.rest.repos.getContent({ owner, repo, path: PREPARATION });
    return true;
  } catch (error) {
    if (error instanceof RequestError && error.status === 404) {
      return false;
    }

    throw error;
  }
}
