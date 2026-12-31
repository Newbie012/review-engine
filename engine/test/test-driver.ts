import { sign as signWebhook } from "@octokit/webhooks-methods";
import { sign as signSession } from "hono/jwt";
import { test, vi } from "vitest";
import type { DashboardData, PastRun } from "../src/server/dashboard-data.ts";
import { EventPoller } from "../src/server/event-poller.ts";
import { type AppSecrets, openApps } from "../src/server/open-app.ts";
import { createServer } from "../src/server/server.ts";
import type { AppInfo } from "../src/settings/app-info.ts";
import { hasSplitApps } from "../src/settings/split-apps.ts";
import {
  generatePersonTestModel,
  generateRepositoryTestModel,
  generatePullTestModel,
  generateCommentTestModel,
  generateLineCommentTestModel,
  generateRunTestModel,
  generateAnswerTestModel,
  generateSettingsTestModel,
  generateUsageTestModel,
  generateMetricsTestModel,
  generateDraftTestModel,
  generateMemoryTestModel,
  generatePreparationTestModel,
  type PersonTestModel,
  type AccessTestModel,
  type RepositoryTestModel,
  type PullNameTestModel,
  type PullTestModel,
  type CommentTestModel,
  type LineCommentTestModel,
  type MainCommentTestModel,
  type StatusTestModel,
  type RunTestModel,
  type FindingTestModel,
  type AnswerTestModel,
  type DraftTestModel,
  type ClaudeCallTestModel,
  type ApprovalTestModel,
  type SettingsTestModel,
  type SettingsFileTestModel,
  type GuestsTestModel,
  type GuestReviewTestModel,
  type GuestTermsTestModel,
  type MemoryTestModel,
  type MetricsTestModel,
  type CommitTestModel,
  type PreparationTestModel,
  type FieldTestModel,
  type NodeAnswerTestModel,
  type AppManifestTestModel,
  type SetupTestModel,
  type SyncTestModel,
} from "./glossary.ts";
import {
  app,
  appInfo,
  addLabelToPull,
  createFakeGitHub,
  GitHubState,
  toIssueEvent,
  toPullEvent,
  type WebhookEvent,
} from "./fakes/github.ts";
import type { Browser } from "./fakes/browser.ts";
import type { NodeServer } from "./fakes/node-server.ts";
import { readRing } from "./fakes/rings.ts";
import type { Setup } from "./fakes/setup.ts";
import type { Sync } from "./fakes/sync.ts";
import type { StartedRun, WorkflowRunner } from "./fakes/workflow.ts";

const SECRETS = {
  APP_ID: "1",
  WEBHOOK_SECRET: "webhook-secret",
  APP_CLIENT_ID: "client",
  APP_CLIENT_SECRET: "client-secret",
};

const INTERNAL_APP_ID = "2";

type Fixtures = { driver: TestDriver };

type AccessChange = { person: PersonTestModel; repository: string; access: AccessTestModel };

type Commits = { person: PersonTestModel; repository?: string; count: number };

type Rename = { person: PersonTestModel; login: string };

type OnePull = { pull: PullNameTestModel };
type OneRepository = { repository: string };

type PullAction = { pull: PullTestModel; by: PersonTestModel };

type LabelAction = PullAction & { label?: string };

type CommentAction = PullAction & { text: string };

type ReplyAction = CommentAction & { to: CommentTestModel | undefined };

type NewLineComment = Partial<LineCommentTestModel> & OnePull;

type PullEventAction = PullAction & { action: string; comment?: LineCommentTestModel };

type RunStart = {
  trigger: string;
  pull: PullNameTestModel;
  commentedAt?: string;
  startedBy?: string;
  earlierTries?: number;
  attempt?: number;
};

type RunEnd = {
  answer?: Partial<AnswerTestModel>;
  draft?: Partial<DraftTestModel>;
  isBroken?: boolean;
};

type Review = { pull: PullNameTestModel; findings?: FindingTestModel[]; note?: string };

export type FinishedRun = { conclusion: "success" | "failure"; claudeCalls: ClaudeCallTestModel[] };

type PageVisit = { person?: PersonTestModel; path: string };

type WrittenText = { label: string; text: string };

type SignIn = { person: PersonTestModel; path?: string };

type Visits = { count: number; route: string };

type Cookie = { name: string; value: string };

type PageRequest = {
  path: string;
  method?: string;
  body?: object | string;
  type?: string;
  origin?: string;
};

type AddedFile = { repository: string; path: string; text: string };

type ChosenOption = { label: string; option: string };

type OptInForm = { person: PersonTestModel; isOptedIn: unknown };

type RoleForm = { person: PersonTestModel; repository: string | null; role: string | null };

type RepositorySettings = { repository: string; changes: Partial<SettingsTestModel> };

type SettingsForm = { repository?: string; changes: object; origin?: string };

type MemoryForm = MemoryTestModel & { version?: string };

type NodeStart = { without: string[] } & Pick<AppInfo, "events" | "apps">;

type EventsFailure = { status: number; headers: Record<string, string> };

type SetupStart = { isSignedIn: boolean };

type FileChanges = Record<string, string | null>;

type SyncStart = { version?: string; answer: string };

type AppCreation = { name: string };

type Delivery = WebhookEvent & { signature?: string };

export const it = test.extend<Fixtures>({
  driver: async ({}, use) => {
    await using driver = new TestDriver();
    await use(driver);
  },
});

export async function signInAsAdmin({ driver }: Fixtures) {
  await driver.signIn({ person: driver.admin });
}

export function toDay({ daysFromNow }: { daysFromNow: number }): string {
  return new Date(Date.now() + daysFromNow * 86_400_000).toISOString().slice(0, 10);
}

export function toCommitAuthor({ login, id }: PersonTestModel) {
  return { name: login, email: `${id}+${login}@users.noreply.github.com` };
}

export class TestDriver {
  readonly admin: PersonTestModel;
  readonly reviewer: PersonTestModel;
  readonly defaultSettings = generateSettingsTestModel();
  private readonly state = new GitHubState();
  private readonly log = vi.spyOn(console, "log");
  private isServerBroken = false;
  private blockedPath: string | undefined;
  private brokenPath: string | undefined;
  private poller: EventPoller | undefined;
  private pollingDelay: number | undefined;
  private readonly cookies = new Map<string, string>();
  private workflow: WorkflowRunner | undefined;
  private browser: Browser | undefined;
  private nodeServer: NodeServer | undefined;
  private setup: Setup | undefined;
  private appInfo: AppInfo = appInfo;
  private server = createServer(appInfo);
  private sync: Sync | undefined;

  constructor() {
    const [login = ""] = appInfo.admins;
    this.admin = this.createPerson({ login });
    this.reviewer = this.createPerson({ login: app.bot, kind: "Bot" });
    this.createRepository({ name: "acme/shop" });
    this.createRepository({ name: "acme/api" });
    const { id } = this.admin;

    this.state.homeFiles.set("app.json", JSON.stringify(appInfo));

    this.writeSettings({
      defaults: this.defaultSettings,
      repositories: {},
      approved: [],
      optedIn: [{ login, id }],
    });

    const askGitHub = createGitHubFetch(this.state);

    vi.spyOn(globalThis, "fetch").mockImplementation((input, init) => {
      return this.browser !== undefined && typeof input === "string" && input.startsWith("/")
        ? this.sendUnlessBlocked(this.browser, input, init)
        : askGitHub(input, init);
    });
  }

  createPerson(overrides?: Partial<PersonTestModel>): PersonTestModel {
    const person = generatePersonTestModel({ id: this.state.createId(), ...overrides });
    this.state.people.push(person);
    return person;
  }

  renamePerson({ person, login }: Rename): PersonTestModel {
    const renamed = { ...person, login };
    this.state.people.splice(this.findPersonIndex(person), 1, renamed);
    return renamed;
  }

  deletePerson(person: PersonTestModel) {
    this.state.people.splice(this.findPersonIndex(person), 1);
  }

  createRepository(overrides?: Partial<RepositoryTestModel>): RepositoryTestModel {
    const repository = generateRepositoryTestModel(overrides);
    this.state.repositories.push(repository);
    return repository;
  }

  addFile({ repository, path, text }: AddedFile) {
    this.getRepository(repository).files[path] = text;
  }

  setAccess({ person, repository, access }: AccessChange) {
    this.getRepository(repository).access.set(person.id, access);
  }

  addCommits({ person, repository = "acme/shop", count }: Commits) {
    this.getRepository(repository).commits.push({ person, count });
  }

  createPull(overrides?: Partial<PullTestModel>): PullTestModel {
    const pull = generatePullTestModel(overrides);
    const { repository, labeledBy } = pull;
    this.getRepository(repository);
    const labelEvents = labeledBy === null ? [] : [{ label: app.name, person: labeledBy }];

    this.state.pulls.push({
      pull,
      labels: labelEvents.map(({ label }) => label),
      labelEvents,
      comments: [],
      lineComments: [],
      statuses: [],
    });

    return pull;
  }

  async openPull(overrides?: Partial<PullTestModel>): Promise<PullTestModel> {
    const pull = this.createPull(overrides);
    await this.sendPullEvent({ action: "opened", pull, by: pull.author });
    return pull;
  }

  async markPullReady({ pull, by }: PullAction) {
    pull.isDraft = false;
    await this.sendPullEvent({ action: "ready_for_review", pull, by });
  }

  async pushToPull({ pull, by }: PullAction) {
    pull.sha = `${pull.sha}-next`;
    await this.sendPullEvent({ action: "synchronize", pull, by });
  }

  async editPull({ pull, by }: PullAction) {
    await this.sendPullEvent({ action: "edited", pull, by });
  }

  async closePull({ pull, by }: PullAction) {
    await this.sendPullEvent({ action: "closed", pull, by });
  }

  async mergePull({ pull, by }: PullAction) {
    pull.isMerged = true;
    await this.sendPullEvent({ action: "closed", pull, by });
  }

  async addLabel({ pull, by, label = app.name }: LabelAction) {
    addLabelToPull({ state: this.state, pull, label, person: by });
    await this.sendWaitingWebhooks();
  }

  listLabels({ pull }: OnePull): string[] {
    return this.state.getPull(pull).labels;
  }

  listStatuses({ pull }: OnePull): StatusTestModel[] {
    return this.state.getPull(pull).statuses;
  }

  findStatus({ pull }: OnePull): StatusTestModel | undefined {
    return this.listStatuses({ pull }).at(-1);
  }

  async commentOnPull({ pull, by, text }: CommentAction): Promise<CommentTestModel> {
    const comment = generateCommentTestModel({ id: this.state.createId(), author: by, text });
    const found = this.state.getPull(pull);
    found.comments.push(comment);
    this.state.events.push(toIssueEvent({ pull: found, comment }));
    await this.sendWaitingWebhooks();
    return comment;
  }

  async commentOnIssue({ pull, by, text }: CommentAction) {
    const comment = generateCommentTestModel({ id: this.state.createId(), author: by, text });
    const { name, event } = toIssueEvent({ pull: this.state.getPull(pull), comment });
    const issue = { number: pull.number, labels: [{ name: app.name }] };
    this.state.events.push({ name, event: { ...event, issue } });
    await this.sendWaitingWebhooks();
  }

  listComments({ pull }: OnePull): CommentTestModel[] {
    return this.state.getPull(pull).comments;
  }

  findMainComment({ pull }: OnePull): MainCommentTestModel | undefined {
    const comment = this.listComments({ pull }).find(({ author, text }) => {
      return author.login === app.bot && text.startsWith("<!--");
    });

    return comment && toMainComment(comment.text);
  }

  createLineComment({ pull, ...overrides }: NewLineComment): LineCommentTestModel {
    const comment = generateLineCommentTestModel({ id: this.state.createId(), ...overrides });
    this.state.getPull(pull).lineComments.push(comment);
    return comment;
  }

  async replyToComment({ pull, by, text, to }: ReplyAction): Promise<LineCommentTestModel> {
    const comment = this.createLineComment({ pull, author: by, text, repliesTo: to?.id ?? null });
    await this.sendPullEvent({ action: "created", pull, by, comment });
    return comment;
  }

  listLineComments({ pull }: OnePull): LineCommentTestModel[] {
    return this.state.getPull(pull).lineComments;
  }

  createRun(overrides?: Partial<RunTestModel>): RunTestModel {
    const run = generateRunTestModel(overrides);
    this.state.runs.push(run);
    return run;
  }

  listRuns(): RunTestModel[] {
    return this.state.runs;
  }

  async startRun(start: RunStart): Promise<StartedRun> {
    const { trigger, pull, commentedAt, startedBy, earlierTries, attempt } = start;
    const workflow = await this.openWorkflow();

    return workflow.start({
      id: this.state.createId(),
      trigger,
      pull,
      commentedAt: commentedAt ?? "",
      startedBy: startedBy ?? "",
      earlierTries: earlierTries ?? 0,
      attempt: attempt ?? 1,
    });
  }

  async finishRun({ run, answer, draft, isBroken }: RunEnd & { run: StartedRun }) {
    const workflow = await this.openWorkflow();

    return workflow.finish({
      run,
      answer: isBroken ? null : generateAnswerTestModel(answer),
      draft: generateDraftTestModel(draft),
      usage: generateUsageTestModel(),
    });
  }

  async runWorkflow(options: RunStart & RunEnd): Promise<FinishedRun> {
    const run = await this.startRun(options);
    return this.finishRun({ ...options, run });
  }

  async runNextWorkflow(end: RunEnd): Promise<FinishedRun> {
    const next = this.state.runs.find(({ status }) => status === "queued");

    if (next === undefined) {
      throw new Error("No run is waiting.");
    }

    next.status = "completed";
    return this.runWorkflow({ ...end, ...next });
  }

  async reviewPull({ pull, findings, note }: Review): Promise<FinishedRun> {
    const answer = generateAnswerTestModel({ findings: findings ?? [] });

    return this.runWorkflow({
      trigger: "review",
      pull,
      answer: { ...answer, note: note ?? answer.note },
    });
  }

  async signIn({ person, path }: SignIn): Promise<Response> {
    this.state.personOnGitHub = person;
    const { headers } = await this.sendRequest({ path: path ?? "/sign-in" });
    const { searchParams } = new URL(headers.get("location") ?? "");
    return this.sendRequest({ path: `/signed-in?code=1&state=${searchParams.get("state")}` });
  }

  signOut(): Promise<Response> {
    return this.sendRequest({ path: "/sign-out", method: "POST", origin: app.site });
  }

  setCookie({ name, value }: Cookie) {
    this.cookies.set(name, value);
  }

  async setEarlierSession({ login, id }: PersonTestModel) {
    const claims = { login, id, aud: "session", exp: 9_999_999_999 };
    const value = await signSession(claims, SECRETS.APP_CLIENT_SECRET, "HS256");
    this.setCookie({ name: "__Host-session", value });
  }

  async readDashboard(): Promise<DashboardData> {
    const response = await this.sendRequest({ path: "/api/dashboard" });
    return response.json();
  }

  async readDashboardAsAdmin(): Promise<DashboardData> {
    const cookies = [...this.cookies];
    await this.signIn({ person: this.admin });
    const data = await this.readDashboard();
    this.cookies.clear();
    cookies.forEach(([name, value]) => this.setCookie({ name, value }));
    return data;
  }

  async leaveWhileGitHubIsStuck({ count, route }: Visits) {
    this.state.stuckRoute = route;

    for (let visit = 0; visit < count; visit++) {
      void this.sendRequest({ path: "/api/dashboard" });
    }

    while (this.state.stuckRequests < count) {
      await new Promise((resolve) => setTimeout(resolve, 1));
    }

    this.state.stuckRoute = undefined;
  }

  refuseNextToken() {
    this.state.refusedTokens = 1;
  }

  pressButton({ pull }: OnePull): Promise<Response> {
    return this.sendRequest({ path: `/again/${pull.repository}/${pull.number}` });
  }

  setSettings({ repository, changes }: RepositorySettings) {
    const settings = this.readSettings();
    const { name } = this.getRepository(repository);

    this.writeSettings({
      ...settings,
      repositories: { ...settings.repositories, [name]: changes },
    });
  }

  saveSettings({ repository, changes, origin }: SettingsForm): Promise<Response> {
    return this.sendRequest({
      method: "PUT",
      path: repository === undefined ? "/api/settings" : `/api/repositories/${repository}/settings`,
      body: changes,
      origin: origin ?? app.site,
    });
  }

  createApproval({ login, id, role, repositoryRoles }: ApprovalTestModel) {
    const settings = this.readSettings();
    const approval = { login, id, role, repositoryRoles };
    this.writeSettings({ ...settings, approved: [...settings.approved, approval] });
  }

  turnOnGuests() {
    this.updateAppInfo({ features: ["guests"] });
  }

  setGuests(guests: Partial<GuestsTestModel>) {
    this.writeSettings({ ...this.readSettings(), guests });
  }

  createGuest({ login, ...terms }: { login: string } & GuestTermsTestModel): PersonTestModel {
    const person = this.createPerson({ login });
    const { guests = {} } = this.readSettings();
    const people = [...(guests.people ?? []), { login, id: person.id, ...terms }];
    this.setGuests({ ...guests, people });
    return person;
  }

  createGuestReviews(reviews: GuestReviewTestModel[]) {
    const saved = reviews.map(({ repository, number, guest, minutesAgo }) => {
      const at = new Date(Date.now() - minutesAgo * 60_000).toISOString();
      return { repository, number, guest, at };
    });

    this.state.homeFiles.set("guest-reviews.json", JSON.stringify(saved));
  }

  changePullDuringRun({ pull, change }: { pull: PullTestModel; change: Partial<PullTestModel> }) {
    this.state.changeAfterRead = () => Object.assign(pull, change);
  }

  addGuest({ login, lastDay }: { login: string; lastDay?: string }): Promise<Response> {
    return this.sendRequest({
      method: "POST",
      path: "/api/guests/people",
      body: { login, lastDay },
      origin: app.site,
    });
  }

  changeGuest({ id }: PersonTestModel, body: object): Promise<Response> {
    const path = `/api/guests/people/${id}`;
    return this.sendRequest({ method: "PUT", path, body, origin: app.site });
  }

  removeGuest({ id }: PersonTestModel): Promise<Response> {
    const path = `/api/guests/people/${id}`;
    return this.sendRequest({ method: "DELETE", path, origin: app.site });
  }

  saveGuestLimits(body: object): Promise<Response> {
    const path = "/api/guests/limits";
    return this.sendRequest({ method: "PUT", path, body, origin: app.site });
  }

  readHomeFile(path: string): string | undefined {
    return this.state.homeFiles.get(path);
  }

  createOptIn({ login, id }: PersonTestModel) {
    const settings = this.readSettings();
    this.writeSettings({ ...settings, optedIn: [...settings.optedIn, { login, id }] });
  }

  listOptIns(): Pick<PersonTestModel, "login" | "id">[] {
    return this.readSettings().optedIn;
  }

  saveOptIn(isOptedIn: unknown): Promise<Response> {
    return this.sendRequest({
      method: "PUT",
      path: "/api/me",
      body: { isOptedIn },
      origin: app.site,
    });
  }

  saveOptInOf({ person, isOptedIn }: OptInForm): Promise<Response> {
    return this.sendRequest({
      method: "PUT",
      path: `/api/approvals/${person.id}/opt-in`,
      body: { isOptedIn },
      origin: app.site,
    });
  }

  readCandidates(): Promise<Response> {
    return this.sendRequest({ path: "/api/candidates" });
  }

  approvePerson({ login }: Pick<PersonTestModel, "login">): Promise<Response> {
    return this.sendRequest({
      method: "POST",
      path: "/api/approvals",
      body: { login },
      origin: app.site,
    });
  }

  removeApproval({ id }: PersonTestModel): Promise<Response> {
    const path = `/api/approvals/${id}`;
    return this.sendRequest({ method: "DELETE", path, origin: app.site });
  }

  saveRole({ person, repository, role }: RoleForm): Promise<Response> {
    return this.sendRequest({
      method: "PUT",
      path: `/api/approvals/${person.id}`,
      body: { repository, role },
      origin: app.site,
    });
  }

  async listApprovals(): Promise<ApprovalTestModel[]> {
    const { settings } = await this.readDashboard();
    return settings.approved ?? [];
  }

  createMemory(overrides?: Partial<MemoryTestModel>): MemoryTestModel {
    const memory = generateMemoryTestModel(overrides);
    this.state.homeFiles.set(`memory/${memory.about}.md`, memory.text);
    return memory;
  }

  saveMemory({ about, text, version }: MemoryForm): Promise<Response> {
    return this.sendRequest({
      method: "PUT",
      path: toMemoryPath(about),
      body: { text, sha: version ?? "" },
      origin: app.site,
    });
  }

  async findMemory({ about }: Pick<MemoryTestModel, "about">): Promise<string | undefined> {
    const { memories } = await this.readDashboardAsAdmin();
    return memories[about]?.text;
  }

  createMetrics(overrides?: Partial<MetricsTestModel>): MetricsTestModel {
    const metrics = generateMetricsTestModel(overrides);
    const { run, ...file } = metrics;
    const path = `metrics/${metrics.repository}/${metrics.number}/${run}.json`;
    this.state.homeFiles.set(path, JSON.stringify(file));
    return metrics;
  }

  async listMetrics(): Promise<PastRun[]> {
    const { runs } = await this.readDashboardAsAdmin();
    return runs;
  }

  createPreparation(overrides?: Partial<PreparationTestModel>): PreparationTestModel {
    const preparation = generatePreparationTestModel(overrides);
    const { files } = this.getRepository(preparation.repository);
    files[".github/prepare-review/action.yml"] = preparation.steps;
    return preparation;
  }

  closeFiles({ repository }: OneRepository) {
    this.state.closedFiles.push(this.getRepository(repository).name);
  }

  readPreparation({ repository }: OneRepository): Promise<Response> {
    return this.sendRequest({ path: `/api/repositories/${repository}/preparation` });
  }

  listCommits(): CommitTestModel[] {
    return this.state.commits;
  }

  listLog(): object[] {
    return this.log.mock.calls.map(([line]) => JSON.parse(line));
  }

  usePolling({ minutesAgo }: { minutesAgo: number }) {
    this.updateAppInfo({ events: "polling" });
    this.pollingDelay = minutesAgo;
  }

  async restartServer() {
    const { appInfo } = this;
    const secrets = await this.readServerSecrets();
    this.poller = new EventPoller({ ...openApps(secrets, hasSplitApps(appInfo)), appInfo });
  }

  async pollEvents(): Promise<number> {
    if (this.poller === undefined) {
      await this.restartServer();
    }

    const pause = await this.poller?.poll();
    await this.sendWaitingWebhooks();
    return pause ?? 0;
  }

  failEvents(failure: EventsFailure | undefined) {
    this.state.eventsFailure = failure;
  }

  forbidOnGitHub(path: string) {
    this.state.forbiddenPath = path;
  }

  setStartBroken(isBroken: boolean) {
    this.state.isStartBroken = isBroken;
  }

  addReaction({ comment, by }: { comment: CommentTestModel; by: PersonTestModel }) {
    this.state.reactionsByPeople.push({ commentId: comment.id, login: by.login });
  }

  listEventRequests(): string[] {
    return this.state.deliveryRequests.splice(0);
  }

  blockServer() {
    this.blockedPath = "/";
  }

  readGuestCandidates(): Promise<Response> {
    return this.sendRequest({ path: "/api/guests/candidates" });
  }

  blockDashboard() {
    this.blockedPath = "/api/dashboard";
  }

  blockGuestCandidates() {
    this.blockedPath = "/api/guests/candidates";
  }

  blockCandidates() {
    this.blockedPath = "/api/candidates";
  }

  stopServer() {
    this.isServerBroken = true;
  }

  breakDashboard() {
    this.brokenPath = "/api/dashboard";
  }

  async openPage({ person, path }: PageVisit) {
    if (person !== undefined) {
      await this.setEarlierSession(person);
    }

    const { Browser } = await import("./fakes/browser.ts");
    this.browser?.close();
    this.browser ??= new Browser();
    await this.browser.open(path);
  }

  holdLastDashboard() {
    this.getBrowser().holdCaches();
  }

  async releaseLastDashboard() {
    await this.getBrowser().releaseCaches();
  }

  updateDashboard() {
    this.getBrowser().updatePage();
  }

  async waitForPage(text: string) {
    await this.getBrowser().waitForText(text);
  }

  async pressOnPage(name: string) {
    await this.getBrowser().press(name);
  }

  async writeOnPage({ label, text }: WrittenText) {
    await this.getBrowser().write(label, text);
  }

  async typeOnPage(keys: string) {
    await this.getBrowser().type(keys);
  }

  async selectOnPage({ label, option }: ChosenOption) {
    await this.getBrowser().select(label, option);
  }

  async openPageHint(text: string) {
    await this.getBrowser().openHint(text);
  }

  async searchOnPage(text: string): Promise<string[]> {
    await this.pressOnPage("Search");
    await this.writeOnPage({ label: "Search", text });
    return this.getBrowser().listResults();
  }

  listPageOptions(): string[] {
    return this.getBrowser().listResults();
  }

  async chooseOnPage(option: string) {
    await this.getBrowser().choose(option);
  }

  readPage(): string {
    return this.getBrowser().readText();
  }

  listPageItems(): string[] {
    return this.getBrowser().listItems();
  }

  listPageTabs(): string[] {
    return this.getBrowser().listTabs();
  }

  listPageLocks(): string[] {
    return this.getBrowser().listLocks();
  }

  listPageStatuses(): string[] {
    return this.getBrowser().listStatuses();
  }

  isSwitchedOn(label: string): boolean {
    return this.getBrowser().isOn(label);
  }

  listPageFields(): FieldTestModel[] {
    return this.getBrowser().listFields();
  }

  findPageLink(name: string): string | null {
    return this.getBrowser().findLink(name);
  }

  listPageIcons(): string[] {
    return this.getBrowser().listIcons();
  }

  listPagePictures(): string[] {
    return this.getBrowser().listPictures();
  }

  readPageTitle(): string {
    return document.title;
  }

  readPageTable(name: string): string[][] {
    return this.getBrowser().readTable(name);
  }

  async sendRequest({ path, method, body, type, origin }: PageRequest): Promise<Response> {
    const headers = new Headers({
      cookie: [...this.cookies].map((pair) => pair.join("=")).join("; "),
      "content-type": type ?? "application/json",
    });

    if (origin !== undefined) {
      headers.set("origin", origin);
    }

    const response = await this.sendToServer(
      new Request(new URL(path, app.site), {
        method: method ?? "GET",
        headers,
        body: typeof body === "object" ? JSON.stringify(body) : body || null,
        redirect: "manual",
      }),
    );

    this.saveCookies(response);
    await this.sendWaitingWebhooks();
    return response;
  }

  setLook(look: string) {
    this.updateAppInfo({ look });
  }

  setLogo({ logo, look }: Pick<AppInfo, "logo" | "look">) {
    this.updateAppInfo({ look, logo });
  }

  removePicturesAddress() {
    this.updateAppInfo({ look: "rings", pictures: undefined });
  }

  setEngineAddress(address: string) {
    this.state.engineAddress = address;
  }

  readRing(name: string): string[] {
    return readRing(name);
  }

  disablePeopleMemory() {
    this.updateAppInfo({ remembersPeople: false });
  }

  async startSetup({ isSignedIn }: SetupStart) {
    const setup = await this.openSetup();
    setup.start({ isSignedIn });
  }

  createAppOnGitHub({ name }: AppCreation): Promise<AppManifestTestModel> {
    return this.getSetup().createApp(name);
  }

  async writeSecrets(changes: Record<string, string>) {
    const setup = await this.openSetup();
    setup.writeSecrets(changes);
  }

  finishSetup(): Promise<SetupTestModel> {
    return this.getSetup().finish();
  }

  async createVersion(changes: FileChanges): Promise<string> {
    const sync = await this.openSync();
    return sync.createVersion(changes);
  }

  async applyVersionToHome(version: string) {
    const sync = await this.openSync();
    sync.applyToHome(version);
  }

  async updateHome(changes: FileChanges) {
    const sync = await this.openSync();
    sync.updateHome(changes);
  }

  async createHomeBranch(changes: FileChanges) {
    const sync = await this.openSync();
    sync.createHomeBranch(changes);
  }

  async readHomeBranch(): Promise<Record<string, string>> {
    const sync = await this.openSync();
    return sync.readHomeBranch();
  }

  async disablePullEdits() {
    const sync = await this.openSync();
    sync.disablePullEdits();
  }

  async enablePullEdits() {
    const sync = await this.openSync();
    sync.enablePullEdits();
  }

  async writeNames(names: string[]) {
    const sync = await this.openSync();
    sync.writeNames(names);
  }

  async runSync({ version, answer }: SyncStart): Promise<SyncTestModel> {
    const sync = await this.openSync();
    return sync.run({ version, answer });
  }

  async startOnNode({ without, ...changes }: NodeStart) {
    const { NodeServer } = await import("./fakes/node-server.ts");
    const secrets = Object.entries(await this.readServerSecrets());
    const known = secrets.filter(([name]) => !without.includes(name));
    this.nodeServer = new NodeServer(Object.fromEntries(known), { ...this.appInfo, ...changes });
  }

  openOnNode(path: string): Promise<NodeAnswerTestModel> {
    return this.getNodeServer().open(path);
  }

  openConnectionToNode(): Promise<void> {
    return this.getNodeServer().openConnection();
  }

  waitForNodeOutput(line: string): Promise<void> {
    return this.getNodeServer().waitForOutput(line);
  }

  stopOnNode(): Promise<number | null> {
    return this.getNodeServer().stop();
  }

  readNodeOutput(): Promise<string> {
    return this.getNodeServer().waitForEnd();
  }

  async sendWebhook({ name, event, signature }: Delivery): Promise<Response> {
    const body = JSON.stringify(this.addInstallation({ name, event }).event);

    return this.sendToServer(
      new Request(app.site, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-github-event": name,
          "x-hub-signature-256": signature ?? (await signWebhook(SECRETS.WEBHOOK_SECRET, body)),
        },
        body,
      }),
    );
  }

  async [Symbol.asyncDispose]() {
    this.browser?.close();
    vi.restoreAllMocks();
    await this.workflow?.[Symbol.asyncDispose]();
    await this.nodeServer?.[Symbol.asyncDispose]();
    await this.setup?.[Symbol.asyncDispose]();
    this.sync?.[Symbol.dispose]();
  }

  private async openSync(): Promise<Sync> {
    const { Sync } = await import("./fakes/sync.ts");
    this.sync ??= new Sync();
    return this.sync;
  }

  disableAccount(account: string) {
    this.state.suspendedAccounts.push(account);
  }

  enableAccount(account: string) {
    this.state.suspendedAccounts.splice(this.state.suspendedAccounts.indexOf(account), 1);
  }

  addInternalApp() {
    this.state.internalAppId = INTERNAL_APP_ID;
    this.updateAppInfo({ apps: "split" });
  }

  writeApps(apps: string) {
    this.state.homeFiles.set("app.json", JSON.stringify({ ...this.appInfo, apps }));
  }

  addAccounts(accounts: string[] | undefined) {
    this.updateAppInfo({ accounts });
  }

  private updateAppInfo(changes: Partial<AppInfo>) {
    this.appInfo = { ...this.appInfo, ...changes };
    this.state.homeFiles.set("app.json", JSON.stringify(this.appInfo));
    this.server = createServer(this.appInfo);
  }

  private async readServerSecrets(): Promise<AppSecrets> {
    return {
      ...SECRETS,
      APP_PRIVATE_KEY: await privateKey,
      ...(this.appInfo.apps === "split" && {
        INTERNAL_APP_ID,
        INTERNAL_APP_PRIVATE_KEY: await privateKey,
      }),
    };
  }

  private async sendToServer(request: Request): Promise<Response> {
    return this.server.fetch(request, {
      ...(await this.readServerSecrets()),
      ASSETS: { fetch: () => Promise.resolve(new Response("The page")) },
    });
  }

  private async openSetup(): Promise<Setup> {
    const { Setup } = await import("./fakes/setup.ts");
    const secrets = { ...SECRETS, APP_PRIVATE_KEY: await privateKey };
    this.setup ??= new Setup(secrets, this.state.homeFiles.get("app.json") ?? "");
    return this.setup;
  }

  private getSetup(): Setup {
    if (this.setup === undefined) {
      throw new Error("Setup isn't running.");
    }

    return this.setup;
  }

  private getNodeServer(): NodeServer {
    if (this.nodeServer === undefined) {
      throw new Error("The server isn't running on Node.");
    }

    return this.nodeServer;
  }

  private getBrowser(): Browser {
    if (this.browser === undefined) {
      throw new Error("No page is open.");
    }

    return this.browser;
  }

  private sendUnlessBlocked(browser: Browser, path: string, init?: RequestInit): Promise<Response> {
    const isBlocked = this.blockedPath !== undefined && path.startsWith(this.blockedPath);
    return isBlocked ? new Promise(() => {}) : browser.waitFor(this.sendFromPage(path, init));
  }

  private async sendFromPage(path: string, init?: RequestInit): Promise<Response> {
    if (this.isServerBroken || path === this.brokenPath) {
      return new Response("<html>", { status: 502 });
    }

    return this.sendRequest({
      path,
      method: init?.method ?? "GET",
      body: String(init?.body ?? ""),
      type: new Headers(init?.headers).get("content-type") ?? "",
      origin: app.site,
    });
  }

  private findPersonIndex({ id }: PersonTestModel): number {
    const index = this.state.people.findIndex((person) => person.id === id);

    if (index === -1) {
      throw new Error(`Nobody has the id ${id}.`);
    }

    return index;
  }

  private async sendPullEvent({ action, pull, by, comment }: PullEventAction) {
    this.state.events.push(
      toPullEvent({ action, pull: this.state.getPull(pull), sender: by, comment }),
    );

    await this.sendWaitingWebhooks();
  }

  private addInstallation({ name, event }: WebhookEvent): WebhookEvent {
    const { repository } = event as { repository?: { owner: { login: string } } };
    const id = this.state.findInstallation(repository?.owner.login ?? "acme");
    return { name, event: { installation: { id }, ...event } };
  }

  private async sendWaitingWebhooks() {
    for (let next = this.state.events.shift(); next; next = this.state.events.shift()) {
      if (this.pollingDelay !== undefined) {
        this.state.addDelivery({ ...this.addInstallation(next), minutesAgo: this.pollingDelay });
        continue;
      }

      const response = await this.sendWebhook(next);

      if (!response.ok) {
        throw new Error(`The server answered ${next.name} with ${response.status}.`);
      }
    }
  }

  private async openWorkflow(): Promise<WorkflowRunner> {
    const { WorkflowRunner } = await import("./fakes/workflow.ts");
    this.workflow ??= await WorkflowRunner.open(this.state);
    return this.workflow;
  }

  private saveCookies({ headers }: Response) {
    for (const cookie of headers.getSetCookie()) {
      const [, name = "", value = ""] = /^([^=]+)=([^;]*)/.exec(cookie) ?? [];
      this.setCookie({ name, value });
    }
  }

  private getRepository(name: string): RepositoryTestModel {
    const repository = this.state.repositories.find((repository) => repository.name === name);

    if (repository === undefined) {
      throw new Error(`There is no ${name}.`);
    }

    return repository;
  }

  private readSettings(): SettingsFileTestModel {
    return JSON.parse(this.state.homeFiles.get("settings.json") ?? "");
  }

  private writeSettings(file: SettingsFileTestModel) {
    this.state.homeFiles.set("settings.json", JSON.stringify(file));
  }
}

function toMainComment(body: string): MainCommentTestModel {
  const markdown = body.replace(/^<!--.*?-->\s*/, "");

  const [, ring, name] =
    /<img height="64" alt="([^"]*)" src="[^"]*\/(\w+)-light\.svg">/.exec(markdown) ?? [];

  const [, picture = name ?? ""] = /<img align="left"[^>]*\/([^/"]+)\.png">/.exec(markdown) ?? [];

  const [, address, label] = /<a href="([^"]+)">.*?alt="([^"]+)"/.exec(markdown) ?? [];
  const text = markdown.replace(/<[^>]+>/g, "").replace(/^#+ /gm, "");
  const [heading = ""] = text.split("\n");

  return {
    title: ring ?? heading,
    picture,
    button: address === undefined || label === undefined ? null : { label, address },
    text,
    markdown,
  };
}

function createGitHubFetch(state: GitHubState): typeof fetch {
  const github = createFakeGitHub(state);

  return async (input, init) => {
    const request = new Request(input, init);

    if (state.stuckRoute !== undefined && request.url.endsWith(state.stuckRoute)) {
      state.stuckRequests += 1;
      return new Promise(() => {});
    }

    const isInstallation = request.headers.get("authorization")?.includes("installation-");

    if (state.refusedTokens > 0 && isInstallation) {
      state.refusedTokens -= 1;
      return Response.json({ message: "Bad credentials" }, { status: 401 });
    }

    const response = await github.fetch(request);

    if (response.status >= 500) {
      throw new Error(await response.text());
    }

    return Object.defineProperty(response, "url", { value: request.url });
  };
}

const privateKey = createPrivateKey();

async function createPrivateKey(): Promise<string> {
  const algorithm = {
    name: "RSASSA-PKCS1-v1_5",
    modulusLength: 2048,
    publicExponent: new Uint8Array([1, 0, 1]),
    hash: "SHA-256",
  };

  const pair = await crypto.subtle.generateKey(algorithm, true, ["sign", "verify"]);

  if (!("privateKey" in pair)) {
    throw new Error("Expected a key pair.");
  }

  const key = await crypto.subtle.exportKey("pkcs8", pair.privateKey);

  if (!("byteLength" in key)) {
    throw new Error("Expected the key as bytes.");
  }

  const text = btoa(String.fromCharCode(...new Uint8Array(key)));
  return `-----BEGIN PRIVATE KEY-----\n${text}\n-----END PRIVATE KEY-----`;
}

function toMemoryPath(about: string): string {
  if (about === "organization") {
    return "/api/memory";
  }

  return about.startsWith("contributors/")
    ? `/api/${about}/memory`
    : `/api/repositories/${about}/memory`;
}
