import { hasSplitApps } from "../settings/split-apps.ts";
import type { Person } from "../settings/settings.ts";
import { appInfo } from "./app-info.ts";
import type { ChangedFile, GitHubRepository } from "./github.ts";
import type { Status } from "./progress.ts";

type PullRequestInfo = {
  title: string;
  created_at: string;
  user: { login: string; id: number; type: string } | null;
  head: { sha: string; repo: { full_name: string } | null };
  base: { ref: string; repo: { default_branch: string } };
  draft: boolean;
  state: string;
  labels: { name: string }[];
};

type IssueEvent = { event: string; actor: Person | null; label?: { name: string } };

type ReviewThread = {
  id: string;
  isResolved: boolean;
  comments: { nodes: { id: string; databaseId: number; viewerDidAuthor: boolean }[] };
};

type ThreadsResponse = {
  data: { repository: { pullRequest: { reviewThreads: { nodes: ReviewThread[] } } } };
};

type Comment = { id: number; user: { login: string } | null; body: string };

type LineCommentInfo = { in_reply_to_id?: number };

type SentLineComment = { id: number; body: string };

export type LineComment = { path: string; line: number; side: "RIGHT"; body: string };

export type ReviewText = { body: string; comments: LineComment[] };

export class PullRequest {
  readonly path: string;
  private readonly repository: GitHubRepository;
  private readonly number: string;

  constructor(repository: GitHubRepository, number: string) {
    this.path = `${repository.name}/${number}`;
    this.repository = repository;
    this.number = number;
  }

  readInfo() {
    const { title, created_at, user, head, labels } = this.repository.read<PullRequestInfo>(
      `pulls/${this.number}`,
    );

    return {
      title,
      openedAt: created_at,
      author: user?.type === "User" ? user.login : "",
      sha: head.sha,
      isFork: head.repo?.full_name !== this.repository.name,
      isLabeled: labels.some(({ name }) => name === appInfo.name),
    };
  }

  readGuestInfo() {
    const { user, head, base, draft, state, labels } = this.repository.read<PullRequestInfo>(
      `pulls/${this.number}`,
    );

    const isLabeled = labels.some(({ name }) => name === appInfo.name);

    return {
      author: user?.type === "User" ? { login: user.login, id: user.id } : null,
      isLabeled,
      isReady:
        state === "open" &&
        !draft &&
        !isLabeled &&
        head.repo?.full_name !== this.repository.name &&
        base.ref === base.repo.default_branch,
    };
  }

  readFiles(): ChangedFile[] {
    return this.repository.readPages(`pulls/${this.number}/files`);
  }

  readParticipants(): Person[] {
    const { user: author } = this.repository.read<PullRequestInfo>(`pulls/${this.number}`);

    const comments = [
      `issues/${this.number}/comments`,
      `pulls/${this.number}/comments`,
      `pulls/${this.number}/reviews`,
    ].flatMap((route) => this.repository.readPages<{ user: Person | null }>(route));

    const people = [{ user: author }, ...comments].flatMap(({ user }) => {
      return user === null ? [] : [[user.id, user] as const];
    });

    return [...new Map(people).values()];
  }

  findLabeler(label: string): Person | null {
    const labeled = this.repository
      .readPages<IssueEvent>(`issues/${this.number}/events`)
      .findLast((event) => event.event === "labeled" && event.label?.name === label);

    return labeled?.actor ?? null;
  }

  removeLabel(label: string) {
    this.repository.delete(`issues/${this.number}/labels/${label}`);
  }

  setStatus(sha: string, status: Status) {
    this.repository.send({
      method: "POST",
      route: `statuses/${sha}`,
      body: { ...status, context: appInfo.name },
    });
  }

  review(sha: string, text: ReviewText): SentLineComment[] {
    const route = `pulls/${this.number}/reviews`;

    const { id } = this.repository.send<{ id: number }>({
      method: "POST",
      route,
      body: { ...text, commit_id: sha, event: "COMMENT" },
    });

    return this.repository.readPages(`${route}/${id}/comments`);
  }

  readComments(): Comment[] {
    return this.repository.readPages(`issues/${this.number}/comments`);
  }

  comment(body: string) {
    this.repository.send({
      method: "POST",
      route: `issues/${this.number}/comments`,
      body: { body },
    });
  }

  editComment(id: number, body: string) {
    this.repository.send({ method: "PATCH", route: `issues/comments/${id}`, body: { body } });
  }

  reply(commentId: number, body: string) {
    const comment = this.repository.read<LineCommentInfo>(`pulls/comments/${commentId}`);
    const firstId = comment.in_reply_to_id ?? commentId;

    this.repository.send({
      method: "POST",
      route: `pulls/${this.number}/comments/${firstId}/replies`,
      body: { body },
    });
  }

  approveComment(commentId: number) {
    this.repository.send({
      method: "POST",
      route: `pulls/comments/${commentId}/reactions`,
      body: { content: "+1" },
    });
  }

  resolveOwnThreads(commentIds: number[]) {
    if (commentIds.length === 0) {
      return;
    }

    for (const { id, isResolved, comments } of this.readThreads()) {
      const [comment] = comments.nodes;

      if (!isResolved && comment?.viewerDidAuthor && commentIds.includes(comment.databaseId)) {
        this.repository.query(
          hasSplitApps(appInfo)
            ? `mutation { minimizeComment(input: { subjectId: "${comment.id}", classifier: RESOLVED }) { minimizedComment { isMinimized } } }`
            : `mutation { resolveReviewThread(input: { threadId: "${id}" }) { thread { id } } }`,
        );
      }
    }
  }

  private readThreads(): ReviewThread[] {
    const [owner, name] = this.repository.name.split("/");

    const response = this.repository.query<ThreadsResponse>(
      `{ repository(owner: "${owner}", name: "${name}") { pullRequest(number: ${this.number}) { reviewThreads(first: 100) { nodes { id isResolved comments(first: 1) { nodes { id databaseId viewerDidAuthor } } } } } } }`,
    );

    return response.data.repository.pullRequest.reviewThreads.nodes;
  }
}
