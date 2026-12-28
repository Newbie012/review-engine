import type { Octokit } from "octokit";

type Comment = { owner: string; repo: string; comment_id: number };

type Reactions = { github: Octokit; comment: Comment; isInThread: boolean };

export class CommentReactions {
  private readonly github: Octokit;
  private readonly comment: Comment;
  private readonly isInThread: boolean;

  constructor({ github, comment, isInThread }: Reactions) {
    this.github = github;
    this.comment = comment;
    this.isInThread = isInThread;
  }

  async hasOneBy(login: string): Promise<boolean> {
    const { listForIssueComment, listForPullRequestReviewComment } = this.github.rest.reactions;
    const comment = { ...this.comment, per_page: 100 };

    const reactions = this.isInThread
      ? await this.github.paginate(listForPullRequestReviewComment, comment)
      : await this.github.paginate(listForIssueComment, comment);

    return reactions.some(({ user }) => user?.login === login);
  }

  async addEyes() {
    const { createForIssueComment, createForPullRequestReviewComment } = this.github.rest.reactions;
    const reaction = { ...this.comment, content: "eyes" as const };

    await (this.isInThread
      ? createForPullRequestReviewComment(reaction)
      : createForIssueComment(reaction));
  }
}
