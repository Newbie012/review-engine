import type { Octokit } from "octokit";
import type { GuestCandidate } from "./dashboard-data.ts";

export async function findGuestCandidates(
  github: Octokit,
  repository: string,
): Promise<GuestCandidate[]> {
  const [owner = "", repo = ""] = repository.split("/");
  const { data } = await github.rest.repos.listContributors({ owner, repo, per_page: 100 });

  return (data || []).flatMap(({ login, id, type, contributions }) => {
    return type === "User" && login !== undefined && id !== undefined
      ? [{ login, id, commits: contributions }]
      : [];
  });
}
