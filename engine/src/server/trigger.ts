import type { Person } from "../settings/settings.ts";

type Label = { name: string };

type User = Person & { type: string };

export type PullRequest = {
  number: number;
  merged: boolean;
  draft: boolean;
  user: User;
  labels: Label[];
  head: { repo: { full_name: string } | null };
  base: { ref: string };
};

type Issue = { number: number; labels: Label[]; pull_request?: object };

export type WebhookEvent = {
  action: string;
  installation: { id: number };
  repository: {
    name: string;
    full_name: string;
    default_branch: string;
    owner: { login: string };
  };
  sender: User;
  label?: Label;
  pull_request?: PullRequest;
  issue?: Issue;
  comment?: { id: number; user: User; body: string; created_at: string; in_reply_to_id?: number };
};

type OpenedPull = { author: Person; isFork: boolean };

export type Trigger = {
  kind: "review" | "reply" | "learn" | "label";
  number: number;
  repliesTo?: number;
  askedBy: Person | null;
  opened: OpenedPull | null;
};

const STARTING_ACTIONS: Record<string, string[]> = {
  pull_request: ["opened", "ready_for_review", "labeled", "synchronize", "reopened", "closed"],
  issue_comment: ["created"],
  pull_request_review_comment: ["created"],
};

type Delivery = { name: string | null; event: WebhookEvent; reviewer: string };

export function canStartRun(name: string, action: string | null): boolean {
  return action !== null && (STARTING_ACTIONS[name] ?? []).includes(action);
}

export function findTrigger(delivery: Delivery): Trigger | null {
  const { event, reviewer } = delivery;
  const pull = event.pull_request ?? (event.issue?.pull_request ? event.issue : undefined);

  if (pull === undefined) {
    return null;
  }

  const opened = findOpenedPull(event);

  const kind = pull.labels.some(({ name }) => name === reviewer)
    ? findKind(delivery)
    : isTagged(event, reviewer) || opened !== null
      ? "label"
      : null;

  if (kind === null) {
    return null;
  }

  const isOnlyReply = kind === "reply" && !isTagged(event, reviewer);
  const repliesTo = isOnlyReply ? event.comment?.in_reply_to_id : undefined;
  const askedBy = event.comment === undefined ? null : event.sender;
  return { kind, number: pull.number, repliesTo, askedBy, opened };
}

function findKind({ name, event, reviewer }: Delivery): Trigger["kind"] | null {
  switch (`${name}.${event.action}`) {
    case "pull_request.labeled":
      return event.label?.name === reviewer ? "review" : null;
    case "pull_request.synchronize":
    case "pull_request.reopened":
      return isFork(event) ? null : "review";
    case "pull_request.closed":
      return event.pull_request?.merged ? "learn" : null;
    case "issue_comment.created":
    case "pull_request_review_comment.created":
      return isTagged(event, reviewer) || isReply(event) ? "reply" : null;
    default:
      return null;
  }
}

function isTagged({ action, comment, sender }: WebhookEvent, reviewer: string): boolean {
  const name = reviewer.replaceAll("-", "-?");
  const hasTag = new RegExp(`@${name}(?![\\w-])`, "i").test(comment?.body ?? "");
  return action === "created" && hasTag && isPerson(sender);
}

function isReply({ comment, sender }: WebhookEvent): boolean {
  return comment?.in_reply_to_id !== undefined && isPerson(sender);
}

function findOpenedPull(event: WebhookEvent): OpenedPull | null {
  const { action, pull_request: pull } = event;
  const isReady = action === "opened" || action === "ready_for_review";
  return isReady && pull?.draft === false ? { author: pull.user, isFork: isFork(event) } : null;
}

export function isFork({ pull_request: pull, repository }: WebhookEvent): boolean {
  return pull?.head.repo?.full_name !== repository.full_name;
}

function isPerson({ type }: User): boolean {
  return type === "User";
}
