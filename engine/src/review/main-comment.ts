import { appInfo } from "./app-info.ts";
import { formatComment, formatRunning } from "./format-comment.ts";
import { NO_PROGRESS, type Progress } from "./progress.ts";
import type { PullRequest } from "./pull-request.ts";

const START = `<!-- ${appInfo.name} `;
const END = " -->";

export class MainComment {
  readonly progress: Progress;
  private readonly id: number | undefined;
  private readonly pull: PullRequest;

  constructor(pull: PullRequest, author: string) {
    const comment = pull
      .readComments()
      .find(({ user, body }) => user?.login === author && body.startsWith(START));

    this.pull = pull;
    this.id = comment?.id;
    this.progress = comment === undefined ? NO_PROGRESS : parseProgress(comment.body);
  }

  save(progress: Progress) {
    this.write(progress, formatComment(progress, this.pull.path));
  }

  showRunning(progress: Progress) {
    this.write(progress, formatRunning(progress));
  }

  private write(progress: Progress, text: string) {
    const body = `${START}${hideProgress(progress)}${END}\n\n${text}`;

    if (this.id === undefined) {
      this.pull.comment(body);
    } else {
      this.pull.editComment(this.id, body);
    }
  }
}

function parseProgress(body: string): Progress {
  return { ...NO_PROGRESS, ...JSON.parse(body.slice(START.length, body.indexOf(END))) };
}

function hideProgress(progress: Progress): string {
  return JSON.stringify(progress).replaceAll(">", "\\u003e");
}
