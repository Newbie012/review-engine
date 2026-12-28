import type { Octokit } from "octokit";
import type { AppInfo } from "../settings/app-info.ts";

type Reviewer = { github: Octokit; appInfo: AppInfo };

type Pull = { owner: string; repository: string; number: string };

export async function addReviewLabel({ github, appInfo }: Reviewer, pull: Pull) {
  const { owner, repository, number } = pull;

  await github.rest.issues.addLabels({
    owner,
    repo: repository,
    issue_number: Number(number),
    labels: [appInfo.name],
  });
}
