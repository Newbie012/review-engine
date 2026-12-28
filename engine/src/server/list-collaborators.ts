import type { Octokit } from "octokit";
import type { Candidate } from "./dashboard-data.ts";

type CollaboratorPage = {
  repository: {
    collaborators: { nodes: { login: string; databaseId: number; name: string | null }[] } | null;
  };
};

const QUERY = `
  query ($owner: String!, $repo: String!, $cursor: String) {
    repository(owner: $owner, name: $repo) {
      collaborators(first: 100, after: $cursor) {
        nodes { login databaseId name }
        pageInfo { hasNextPage endCursor }
      }
    }
  }
`;

export async function listCollaborators(github: Octokit, repository: string): Promise<Candidate[]> {
  const [owner = "", repo = ""] = repository.split("/");
  const page = await github.graphql.paginate<CollaboratorPage>(QUERY, { owner, repo });

  return (page.repository.collaborators?.nodes ?? []).map(({ login, databaseId, name }) => {
    return { login, id: databaseId, name };
  });
}
