import { type Context, Hono } from "hono";
import { packTar } from "modern-tar";
import type { AppInfo } from "../../src/settings/app-info.ts";
import {
  generateCommentTestModel,
  generateLineCommentTestModel,
  type PersonTestModel,
  type AccessTestModel,
  type RepositoryTestModel,
  type PullNameTestModel,
  type PullTestModel,
  type CommentTestModel,
  type LineCommentTestModel,
  type StatusTestModel,
  type RunTestModel,
  type CommitTestModel,
} from "../glossary.ts";

export const appInfo = {
  repository: "acme/reviews",
  name: "review-owl",
  site: "https://owl.acme.test",
  admins: ["olivia"],
  pictures: "https://pictures.acme.test/owl",
} satisfies AppInfo;

export const HOME_COMMIT = "5ca1ab1e";

const HOME_INSTALLATION = 2;

export const app = { ...appInfo, bot: `${appInfo.name}[bot]` };

type LabelEvent = { label: string; person: PersonTestModel };

type PullState = {
  pull: PullTestModel;
  labels: string[];
  labelEvents: LabelEvent[];
  comments: CommentTestModel[];
  lineComments: LineCommentTestModel[];
  statuses: StatusTestModel[];
};

export type WebhookEvent = { name: string; event: object };

type DeliveryState = WebhookEvent & { id: string; deliveredAt: string };

type NewDelivery = WebhookEvent & { minutesAgo: number };

type FileChange = {
  message: string;
  content: string;
  sha?: string;
  author?: { name: string; email: string };
};

type TreeObject =
  { oid: string; text: string } | { entries: { name: string; object: TreeObject | null }[] };

const WORKFLOW = {
  name: "github-actions[bot]",
  email: "41898282+github-actions[bot]@users.noreply.github.com",
};

type PullEvent = {
  action: string;
  pull: PullState;
  sender: PersonTestModel;
  label?: string;
  comment?: LineCommentTestModel;
};

type IssueEvent = { pull: PullState; comment: CommentTestModel };

type NewLabel = {
  state: GitHubState;
  pull: PullNameTestModel;
  label: string;
  person: PersonTestModel;
};

const REPOSITORY = "/repos/:owner/:repo";
const PULL = `${REPOSITORY}/pulls/:number{[0-9]+}`;
const ISSUE = `${REPOSITORY}/issues/:number{[0-9]+}`;

type Dispatch = { ref: string; inputs: Record<string, string> };

type CollaboratorQuestion = { owner: string; repo: string; cursor?: string | null };

type GraphQlQuestion = { query: string; variables: CollaboratorQuestion };

type NewReview = { body: string; comments: { path: string; line: number; body: string }[] };

type NewStatus = { state: string; description: string; context: string };

export class GitHubState {
  readonly people: PersonTestModel[] = [];
  readonly repositories: RepositoryTestModel[] = [];
  readonly pulls: PullState[] = [];
  readonly runs: RunTestModel[] = [];
  readonly homeFiles = new Map<string, string>();
  readonly commits: CommitTestModel[] = [];
  readonly events: WebhookEvent[] = [];
  readonly deliveries: DeliveryState[] = [];
  readonly runTimes = new Map<string, string>();
  readonly deliveryRequests: string[] = [];
  readonly reactionsByPeople: { commentId: number; login: string }[] = [];
  isStartBroken = false;
  changeAfterRead: (() => void) | undefined;
  forbiddenPath: string | undefined;
  eventsFailure: { status: number; headers: Record<string, string> } | undefined;
  personOnGitHub: PersonTestModel | undefined;
  stuckRoute: string | undefined;
  refusedTokens = 0;
  readonly suspendedAccounts: string[] = [];
  internalAppId: string | undefined;
  readonly closedFiles: string[] = [];
  engineAddress: string | null = null;
  stuckRequests = 0;
  private lastId = 100;

  createId(): number {
    this.lastId += 1;
    return this.lastId;
  }

  addDelivery({ name, event, minutesAgo }: NewDelivery) {
    const id = `38621996381865${String(this.createId()).padStart(5, "0")}`;
    const deliveredAt = new Date(Date.now() - minutesAgo * 60_000).toISOString();
    this.deliveries.push({ id, name, event, deliveredAt });
  }

  listAccounts(): string[] {
    return [
      ...new Set([app.repository, ...this.repositories.map(({ name }) => name)].map(toOwner)),
    ];
  }

  findSuspension(account: string): string | null {
    return this.suspendedAccounts.includes(account) ? "2026-12-26T09:00:00Z" : null;
  }

  findInstallation(account: string): number {
    return this.listAccounts().indexOf(account) + 5;
  }

  isHiddenFrom(c: Context, repository: string): boolean {
    const [, id] = /installation-(\d+)$/.exec(c.req.header("authorization") ?? "") ?? [];
    const isHomeOfItsOwnApp = this.internalAppId !== undefined && repository === app.repository;

    const installation = isHomeOfItsOwnApp
      ? HOME_INSTALLATION
      : this.findInstallation(toOwner(repository));

    return id !== undefined && Number(id) !== installation;
  }

  findPull({ repository, number }: PullNameTestModel): PullState | undefined {
    return this.pulls.find(({ pull }) => {
      return pull.repository === repository && pull.number === number;
    });
  }

  getPull(name: PullNameTestModel): PullState {
    const pull = this.findPull(name);

    if (pull === undefined) {
      throw new Error(`There is no ${name.repository}#${name.number}.`);
    }

    return pull;
  }

  findComment(id: number): CommentTestModel | LineCommentTestModel | undefined {
    return this.pulls
      .flatMap(({ comments, lineComments }) => [...comments, ...lineComments])
      .find((comment) => comment.id === id);
  }
}

export function createFakeGitHub(state: GitHubState): Hono {
  const github = new Hono();
  addAccountRoutes(github, state);
  addDeliveryRoutes(github, state);
  addHomeRoutes(github, state);
  addPullRoutes(github, state);
  addCommentRoutes(github, state);

  github.notFound((c) => {
    return c.json({ message: `Unexpected request: ${c.req.method} ${c.req.path}` }, 501);
  });

  github.onError((error, c) => c.json({ message: error.message }, 500));
  return github;
}

function addAccountRoutes(github: Hono, state: GitHubState) {
  const expiry = "2999-01-01T00:00:00Z";

  github.use("/repos/:owner/:repo/*", async (c, next) => {
    return state.isHiddenFrom(c, toName(c)) ? toNotFound(c) : next();
  });

  github.use(async (c, next) => {
    const { forbiddenPath } = state;
    const isForbidden = forbiddenPath !== undefined && c.req.path.endsWith(forbiddenPath);
    return isForbidden ? c.json({ message: "Forbidden" }, 403) : next();
  });

  github.get("/app/installations", (c) => {
    return c.json(
      state.listAccounts().map((login) => {
        return {
          id: state.findInstallation(login),
          account: { login },
          suspended_at: state.findSuspension(login),
        };
      }),
    );
  });

  github.post("/app/installations/:id/access_tokens", (c) => {
    if (Number(c.req.param("id")) === HOME_INSTALLATION) {
      return c.json({ token: `installation-${HOME_INSTALLATION}`, expires_at: expiry }, 201);
    }

    const account = state.listAccounts().find((login) => {
      return state.findInstallation(login) === Number(c.req.param("id"));
    });

    if (account === undefined || state.findSuspension(account) !== null) {
      return c.json({ message: "This installation has been suspended" }, 403);
    }

    const token = `installation-${c.req.param("id")}`;
    return c.json({ token, expires_at: expiry, permissions: {} }, 201);
  });

  github.post("/login/oauth/access_token", (c) => {
    return c.json({ access_token: "user-token", token_type: "bearer", scope: "" });
  });

  github.get("/user", (c) => {
    return state.personOnGitHub ? c.json(toUser(state.personOnGitHub)) : toNotFound(c);
  });

  github.get("/users/:login", (c) => {
    const person = findPerson(state, c.req.param("login"));
    return person ? c.json(toUser(person)) : toNotFound(c);
  });

  github.get("/installation/repositories", (c) => {
    const repositories = state.repositories
      .filter(({ name, hasApp }) => hasApp && !state.isHiddenFrom(c, name))
      .map(({ name, isArchived }) => ({ full_name: name, archived: isArchived }));

    return c.json({ total_count: repositories.length, repositories });
  });

  github.get(`${REPOSITORY}/installation`, (c) => {
    if (state.internalAppId === undefined) {
      return c.json({ id: state.findInstallation(c.req.param("owner")) });
    }

    const isInternalApp = readAppId(c) === state.internalAppId;
    return isInternalApp ? c.json({ id: HOME_INSTALLATION }) : toNotFound(c);
  });

  github.get(`${REPOSITORY}/collaborators/:login/permission`, (c) => {
    const person = findPerson(state, c.req.param("login"));
    const repository = state.repositories.find(({ name }) => name === toName(c));

    if (person === undefined || repository === undefined) {
      return toNotFound(c);
    }

    const access = repository.access.get(person.id) ?? "none";
    return c.json({ ...toPermission(access), user: toUser(person) });
  });
}

function addDeliveryRoutes(github: Hono, state: GitHubState) {
  const size = 2;

  github.get("/app/hook/deliveries", (c) => {
    state.deliveryRequests.push(c.req.path);

    if (state.eventsFailure !== undefined) {
      const { status, headers } = state.eventsFailure;
      return Response.json({ message: "Slow down" }, { status, headers });
    }

    const start = Number(c.req.query("cursor") ?? 0);
    const newest = state.deliveries.toReversed();

    const items = newest.slice(start, start + size).map(({ id, name, event, deliveredAt }) => {
      const action = "action" in event ? event.action : null;
      return `{"id":${id},"delivered_at":"${deliveredAt}","event":"${name}","action":"${action}"}`;
    });

    if (start + size < newest.length) {
      const next = `https://api.github.com/app/hook/deliveries?cursor=${start + size}`;
      c.header("link", `<${next}>; rel="next"`);
    }

    c.header("content-type", "application/json");
    return c.body(`[${items.join(",")}]`);
  });

  github.get("/app/hook/deliveries/:id", (c) => {
    state.deliveryRequests.push(c.req.path);
    const delivery = state.deliveries.find(({ id }) => id === c.req.param("id"));
    return delivery ? c.json({ request: { payload: delivery.event } }) : toNotFound(c);
  });
}

function addHomeRoutes(github: Hono, state: GitHubState) {
  const files = new HomeFiles(state);

  github.post("/graphql", async (c) => {
    const { query, variables } = await c.req.json<GraphQlQuestion>();

    if (query.includes("collaborators")) {
      return state.isHiddenFrom(c, `${variables.owner}/${variables.repo}`)
        ? toNotFound(c)
        : c.json({ data: { repository: readCollaborators(state, variables) } });
    }

    if (state.isHiddenFrom(c, app.repository)) {
      return toNotFound(c);
    }

    if (query.includes("minimizeComment")) {
      return c.json({ data: hideComment(state, query) });
    }

    if (query.includes("resolveReviewThread") && state.internalAppId === undefined) {
      return c.json({ data: resolveThread(state, query) });
    }

    return query.includes("reviewThreads")
      ? c.json({ data: { repository: readThreads(state, query) } })
      : c.json({ data: { repository: await files.readTrees(query) } });
  });

  github.get(`${REPOSITORY}/contributors`, (c) => {
    const repository = state.repositories.find(({ name }) => name === toName(c));

    if (repository === undefined || repository.commits.length === 0) {
      return c.body(null, 204);
    }

    return c.json(
      repository.commits
        .slice(0, Number(c.req.query("per_page") ?? 30))
        .map(({ person, count }) => ({
          ...toUser(person),
          contributions: count,
        })),
    );
  });

  github.get(`${REPOSITORY}/contents/:path{.+}`, async (c) => {
    const path = c.req.param("path");

    if (state.closedFiles.includes(toName(c))) {
      return c.json({ message: "Resource not accessible by integration" }, 403);
    }

    if (toName(c) !== app.repository) {
      const text = state.repositories.find(({ name }) => name === toName(c))?.files[path];
      return text === undefined ? toNotFound(c) : c.json({ content: encode(text) });
    }

    const file = await files.find(path);
    return file ? c.json(file) : toNotFound(c);
  });

  github.get(`${REPOSITORY}/tarball/HEAD`, async (c) => {
    return toName(c) === app.repository ? await files.pack() : toNotFound(c);
  });

  github.put(`${REPOSITORY}/contents/:path{.+}`, async (c) => {
    if (toName(c) !== app.repository) {
      return toNotFound(c);
    }

    const change = await c.req.json<FileChange>();
    const isSaved = await files.save(c.req.param("path"), change);
    return isSaved ? c.json({}) : toConflict(c, change);
  });

  github.get(`${REPOSITORY}/actions/workflows/review.yml/runs`, (c) => {
    const since = c.req.query("created")?.replace(">=", "") ?? "";
    const recent = state.runs.filter((run) => (state.runTimes.get(run.address) ?? "") >= since);

    const runs = recent.toReversed().map(({ trigger, pull, status, address }) => ({
      display_title: `${trigger} ${pull.repository}#${pull.number}`,
      status,
      html_url: address,
    }));

    return c.json({ total_count: runs.length, workflow_runs: runs });
  });

  github.post(`${REPOSITORY}/actions/workflows/review.yml/dispatches`, async (c) => {
    const { ref, inputs } = await c.req.json<Dispatch>();

    if (toName(c) !== app.repository || ref !== "main") {
      return c.json({ message: `No workflow for ${ref}` }, 422);
    }

    if (state.isStartBroken) {
      return c.json({ message: "Actions is down" }, 422);
    }

    const id = state.createId();
    const address = `https://github.com/${app.repository}/actions/runs/${id}`;
    state.runTimes.set(address, new Date().toISOString());

    state.runs.push({
      trigger: inputs.trigger ?? "",
      pull: {
        repository: `${inputs.owner}/${inputs.repository}`,
        number: Number(inputs.number),
      },
      commentedAt: inputs["commented-at"] ?? "",
      startedBy: inputs["started-by"] ?? "",
      earlierTries: Number(inputs["earlier-tries"] ?? "0"),
      status: "queued",
      address,
    });

    return c.json({ workflow_run_id: id });
  });
}

function addPullRoutes(github: Hono, state: GitHubState) {
  github.get(`${REPOSITORY}/pulls`, (c) => {
    const pulls = state.pulls.filter(({ pull }) => pull.repository === toName(c));
    return c.json(pulls.map(toPullRequest));
  });

  github.get(PULL, (c) => {
    const pull = toPullRequest(findPull(state, c));
    state.changeAfterRead?.();
    state.changeAfterRead = undefined;
    return c.json(pull);
  });

  github.get(`${PULL}/files`, (c) => c.json(findPull(state, c).pull.files));

  github.get(`${ISSUE}/labels`, (c) => {
    const pull = state.findPull(toPullName(c));
    return pull === undefined ? toNotFound(c) : c.json(toLabels(pull));
  });

  github.post(`${ISSUE}/labels`, async (c) => {
    const { labels } = await c.req.json<{ labels: string[] }>();

    for (const label of labels) {
      addLabelToPull({ state, pull: toPullName(c), label, person: getReviewer(state) });
    }

    return c.json([]);
  });

  github.delete(`${ISSUE}/labels/:label`, (c) => {
    const { labels } = findPull(state, c);
    labels.splice(labels.indexOf(c.req.param("label")), 1);
    return c.json([]);
  });

  github.get(`${ISSUE}/events`, (c) => {
    const { labelEvents } = findPull(state, c);

    return c.json(
      labelEvents.map(({ label, person }) => {
        return { event: "labeled", actor: toUser(person), label: { name: label } };
      }),
    );
  });

  github.post(`${REPOSITORY}/statuses/:sha`, async (c) => {
    const { state: result, description, context } = await c.req.json<NewStatus>();
    const sha = c.req.param("sha");

    const found = state.pulls.find(({ pull }) => {
      return pull.repository === toName(c) && pull.sha === sha;
    });

    found?.statuses.push({ sha, name: context, state: result, description });
    return found ? c.json({}) : toNotFound(c);
  });
}

function addCommentRoutes(github: Hono, state: GitHubState) {
  github.get(`${ISSUE}/comments`, (c) => c.json(findPull(state, c).comments.map(toComment)));

  github.post(`${ISSUE}/comments`, async (c) => {
    const { body: text } = await c.req.json<{ body: string }>();
    const author = getReviewer(state);
    const comment = generateCommentTestModel({ id: state.createId(), author, text });
    findPull(state, c).comments.push(comment);
    return c.json(toComment(comment));
  });

  github.patch(`${REPOSITORY}/issues/comments/:id`, async (c) => {
    const comment = getComment(state, c);
    comment.text = (await c.req.json<{ body: string }>()).body;
    return c.json(toComment(comment));
  });

  for (const kind of ["issues", "pulls"]) {
    github.post(`${REPOSITORY}/${kind}/comments/:id/reactions`, async (c) => {
      const { content } = await c.req.json<{ content: string }>();
      getCommentOfKind(state, c, kind).reactions.push(content);
      return c.json({});
    });

    github.get(`${REPOSITORY}/${kind}/comments/:id/reactions`, (c) => {
      const { id, reactions } = getCommentOfKind(state, c, kind);
      const own = reactions.map((content) => ({ content, user: { login: app.bot } }));
      const others = state.reactionsByPeople.filter(({ commentId }) => commentId === id);
      return c.json([...others.map(({ login }) => ({ content: "eyes", user: { login } })), ...own]);
    });
  }

  github.get(`${REPOSITORY}/pulls/comments/:id`, (c) => {
    const comment = getComment(state, c);
    const repliesTo = "repliesTo" in comment ? comment.repliesTo : null;
    return c.json({ ...toComment(comment), in_reply_to_id: repliesTo ?? undefined });
  });

  github.post(`${PULL}/comments/:id/replies`, async (c) => {
    const { body: text } = await c.req.json<{ body: string }>();

    findPull(state, c).lineComments.push(
      generateLineCommentTestModel({
        id: state.createId(),
        author: getReviewer(state),
        text,
        repliesTo: getComment(state, c).id,
      }),
    );

    return c.json({});
  });

  github.get(`${PULL}/comments`, (c) => c.json(findPull(state, c).lineComments.map(toComment)));
  github.get(`${PULL}/reviews`, (c) => c.json([]));

  github.post(`${PULL}/reviews`, async (c) => {
    const { body, comments } = await c.req.json<NewReview>();
    const { lineComments, comments: conversation } = findPull(state, c);
    const author = getReviewer(state);
    const reviewId = state.createId();

    if (body !== "") {
      conversation.push(generateCommentTestModel({ id: reviewId, author, text: body }));
    }

    for (const { path, line, body: text } of comments) {
      const id = state.createId();
      lineComments.push(generateLineCommentTestModel({ id, author, text, path, line, reviewId }));
    }

    return c.json({ id: reviewId });
  });

  github.get(`${PULL}/reviews/:id/comments`, (c) => {
    const reviewId = Number(c.req.param("id"));

    const comments = findPull(state, c).lineComments.filter((comment) => {
      return comment.reviewId === reviewId;
    });

    return c.json(comments.map(toComment));
  });
}

function readThreads(state: GitHubState, query: string) {
  const [, owner, name, number] =
    /owner: "([^"]+)", name: "([^"]+)"\) \{ pullRequest\(number: (\d+)\)/.exec(query) ?? [];

  const { lineComments } = state.getPull({
    repository: `${owner}/${name}`,
    number: Number(number),
  });

  const nodes = lineComments
    .filter(({ repliesTo }) => repliesTo === null)
    .map(({ id, author, isResolved }) => {
      const comment = {
        id: `comment-${id}`,
        databaseId: id,
        viewerDidAuthor: author.login === app.bot,
      };
      return { id: `thread-${id}`, isResolved, comments: { nodes: [comment] } };
    });

  return { pullRequest: { reviewThreads: { nodes } } };
}

function resolveThread(state: GitHubState, query: string) {
  const [, id] = /threadId: "thread-(\d+)"/.exec(query) ?? [];
  const comment = state.findComment(Number(id));

  if (comment !== undefined && "isResolved" in comment) {
    comment.isResolved = true;
  }

  return {};
}

function hideComment(state: GitHubState, query: string) {
  const [, id] = /subjectId: "comment-(\d+)", classifier: RESOLVED/.exec(query) ?? [];
  const comment = state.findComment(Number(id));

  if (comment !== undefined && "isHidden" in comment) {
    comment.isHidden = true;
  }

  return {};
}

function toPermission(access: AccessTestModel) {
  switch (access) {
    case "none":
      return { permission: "none", role_name: "" };
    case "triage":
      return { permission: "read", role_name: access };
    case "maintain":
      return { permission: "write", role_name: access };
    case "read":
    case "write":
    case "admin":
      return { permission: access, role_name: access };
  }
}

function findPerson(state: GitHubState, login: string): PersonTestModel | undefined {
  return state.people.find((person) => person.login === login);
}

function getReviewer(state: GitHubState): PersonTestModel {
  const reviewer = findPerson(state, app.bot);

  if (reviewer === undefined) {
    throw new Error("The reviewer has no account.");
  }

  return reviewer;
}

function getCommentOfKind(state: GitHubState, c: Context, kind: string) {
  const comment = getComment(state, c);

  if ("line" in comment !== (kind === "pulls")) {
    throw new Error(`There is no such comment in ${kind}.`);
  }

  return comment;
}

function getComment(state: GitHubState, c: Context): CommentTestModel {
  const comment = state.findComment(Number(c.req.param("id")));

  if (comment === undefined) {
    throw new Error(`There is no comment ${c.req.param("id")}.`);
  }

  return comment;
}

function findPull(state: GitHubState, c: Context): PullState {
  return state.getPull(toPullName(c));
}

function toPullName(c: Context): PullNameTestModel {
  return { repository: toName(c), number: Number(c.req.param("number")) };
}

function readCollaborators(state: GitHubState, { owner, repo, cursor }: CollaboratorQuestion) {
  const size = 2;
  const repository = state.repositories.find(({ name }) => name === `${owner}/${repo}`);
  const people = state.people.filter(({ id }) => repository?.access.has(id));
  const start = Number(cursor ?? 0);
  const end = start + size;

  return {
    collaborators: {
      nodes: people
        .slice(start, end)
        .map(({ login, id, name }) => ({ login, databaseId: id, name })),
      pageInfo: { hasNextPage: end < people.length, endCursor: String(end) },
    },
  };
}

function readAppId(c: Context): string {
  const [, claims = ""] = (c.req.header("authorization") ?? "").split(".");
  return String(JSON.parse(atob(claims.replaceAll("-", "+").replaceAll("_", "/"))).iss);
}

function toOwner(repository: string): string {
  return repository.replace(/\/.*/, "");
}

function toName(c: Context): string {
  return `${c.req.param("owner")}/${c.req.param("repo")}`;
}

function toConflict(c: Context, { sha }: FileChange) {
  return sha === undefined
    ? c.json({ message: `Invalid request.\n\n"sha" wasn't supplied.`, status: "422" }, 422)
    : c.json({ message: "The file has changed.", status: "409" }, 409);
}

function toNotFound(c: Context) {
  return c.json({ message: "Not Found", status: "404" }, 404);
}

export function addLabelToPull({ state, pull, label, person }: NewLabel) {
  const found: PullState = state.getPull(pull);
  found.labels.push(label);
  found.labelEvents.push({ label, person });
  state.events.push(toPullEvent({ action: "labeled", pull: found, sender: person, label }));
}

class HomeFiles {
  private readonly state: GitHubState;

  constructor(state: GitHubState) {
    this.state = state;
  }

  async find(path: string) {
    const text = this.state.homeFiles.get(path);
    return text === undefined ? undefined : { sha: await toSha(text), content: encode(text) };
  }

  async save(path: string, { message, content, sha, author }: FileChange): Promise<boolean> {
    const before = this.state.homeFiles.get(path);
    const current = await this.find(path);

    if (current?.sha !== sha || this.state.homeFiles.get(path) !== before) {
      return false;
    }

    this.state.homeFiles.set(path, decode(content));
    this.state.commits.push({ path, message, author: author ?? WORKFLOW });
    return true;
  }

  async readTrees(query: string) {
    const trees = [...query.matchAll(/(\w+): object\(expression: "HEAD:([^"]+)"\)/g)].map(
      async ([, name = "", path = ""]) => [name, await this.readTree(path)],
    );

    return Object.fromEntries(await Promise.all(trees));
  }

  async pack(): Promise<Response> {
    const top = `${app.repository.replace("/", "-")}-${HOME_COMMIT}`;

    const files = [...this.state.homeFiles].map(([path, text]) => {
      const size = new TextEncoder().encode(text).length;
      return { header: { name: `${top}/${path}`, size, type: "file" as const }, body: text };
    });

    const folders = files.flatMap(({ header: { name } }) => {
      return [...name.matchAll(/\//g)].map(({ index }) => name.slice(0, index + 1));
    });

    const entries = [...new Set(folders)].map((name) => {
      return { header: { name, size: 0, type: "directory" as const } };
    });

    const { body } = new Response(await packTar([...entries, ...files]));
    return new Response(body?.pipeThrough(new CompressionStream("gzip")));
  }

  private async readTree(path: string): Promise<TreeObject | null> {
    const text = this.state.homeFiles.get(path);

    if (text !== undefined) {
      return { oid: await toSha(text), text };
    }

    const names = [...this.state.homeFiles.keys()]
      .filter((file) => file.startsWith(`${path}/`))
      .map((file) => file.slice(path.length + 1).replace(/\/.*/, ""));

    if (names.length === 0) {
      return null;
    }

    const entries = [...new Set(names)].map(async (name) => {
      return { name, object: await this.readTree(`${path}/${name}`) };
    });

    return { entries: await Promise.all(entries) };
  }
}

async function toSha(text: string): Promise<string> {
  const content = new TextEncoder().encode(text);
  const header = new TextEncoder().encode(`blob ${content.length}\0`);
  const digest = await crypto.subtle.digest("SHA-1", new Uint8Array([...header, ...content]));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

function encode(text: string): string {
  return btoa(String.fromCharCode(...new TextEncoder().encode(text)));
}

function decode(content: string): string {
  return new TextDecoder().decode(Uint8Array.from(atob(content), (char) => char.charCodeAt(0)));
}

export function toPullEvent({ action, pull, sender, label, comment }: PullEvent): WebhookEvent {
  return {
    name: comment === undefined ? "pull_request" : "pull_request_review_comment",
    event: {
      action,
      repository: toRepository(pull.pull.repository),
      sender: toUser(sender),
      pull_request: toPullRequest(pull),
      label: label === undefined ? undefined : { name: label },
      comment: comment && {
        ...toComment(comment),
        in_reply_to_id: comment.repliesTo ?? undefined,
      },
    },
  };
}

export function toIssueEvent({ pull, comment }: IssueEvent): WebhookEvent {
  return {
    name: "issue_comment",
    event: {
      action: "created",
      repository: toRepository(pull.pull.repository),
      sender: toUser(comment.author),
      issue: { number: pull.pull.number, labels: toLabels(pull), pull_request: {} },
      comment: toComment(comment),
    },
  };
}

function toPullRequest({ pull, labels }: PullState) {
  const repository = pull.isFork ? `${pull.author.login}/shop` : pull.repository;

  return {
    number: pull.number,
    title: pull.title,
    merged: pull.isMerged,
    draft: pull.isDraft,
    user: toUser(pull.author),
    labels: labels.map((name) => ({ name })),
    head: { sha: pull.sha, repo: { full_name: repository } },
    base: { ref: pull.into, repo: { default_branch: "main" } },
    state: pull.isClosed ? "closed" : "open",
    created_at: pull.openedAt,
  };
}

function toUser({ login, id, kind }: PersonTestModel) {
  return { login, id, type: kind };
}

function toComment({ id, author, text, createdAt }: CommentTestModel) {
  return { id, user: toUser(author), body: text, created_at: createdAt };
}

function toLabels({ labels }: PullState) {
  return labels.map((name) => ({ name }));
}

function toRepository(fullName: string) {
  const [login = "", name = ""] = fullName.split("/");
  return { name, full_name: fullName, default_branch: "main", owner: { login } };
}
