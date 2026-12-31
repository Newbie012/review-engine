export interface PersonTestModel {
  login: string;
  id: number;
  kind: "User" | "Organization" | "Bot";
  name: string | null;
}

export interface ApprovalTestModel extends Pick<PersonTestModel, "login" | "id"> {
  role?: string;
  repositoryRoles?: Record<string, string>;
}

export function generatePersonTestModel(overrides?: Partial<PersonTestModel>): PersonTestModel {
  return { login: "stranger", id: 1, kind: "User", name: null, ...overrides };
}

export type AccessTestModel = "none" | "read" | "triage" | "write" | "maintain" | "admin";

export interface RepositoryTestModel {
  name: string;
  hasApp: boolean;
  isArchived: boolean;
  access: Map<PersonTestModel["id"], AccessTestModel>;
  files: Record<string, string>;
  commits: { person: PersonTestModel; count: number }[];
}

export function generateRepositoryTestModel(
  overrides?: Partial<RepositoryTestModel>,
): RepositoryTestModel {
  return {
    name: "acme/shop",
    hasApp: true,
    isArchived: false,
    access: new Map(),
    files: {},
    commits: [],
    ...overrides,
  };
}

export interface FileTestModel {
  filename: string;
  additions: number;
  deletions: number;
  status: string;
  patch?: string;
}

export interface PullNameTestModel {
  repository: string;
  number: number;
}

export interface PullTestModel extends PullNameTestModel {
  title: string;
  author: PersonTestModel;
  labeledBy: PersonTestModel | null;
  sha: string;
  isDraft: boolean;
  isFork: boolean;
  isMerged: boolean;
  isClosed: boolean;
  into: string;
  openedAt: string;
  files: FileTestModel[];
}

export function generatePullTestModel(overrides?: Partial<PullTestModel>): PullTestModel {
  return {
    repository: "acme/shop",
    number: 7,
    title: "Sell shoes",
    author: generatePersonTestModel(),
    labeledBy: null,
    sha: "abc",
    isDraft: false,
    isFork: false,
    isMerged: false,
    isClosed: false,
    into: "main",
    openedAt: "2026-12-26T09:00:00Z",
    files: [
      {
        filename: "src/shoe.ts",
        additions: 2,
        deletions: 1,
        status: "modified",
        patch: "@@ -10,2 +10,3 @@\n one\n-two\n+three\n+four",
      },
    ],
    ...overrides,
  };
}

export interface CommentTestModel {
  id: number;
  author: PersonTestModel;
  text: string;
  createdAt: string;
  reactions: string[];
}

export function generateCommentTestModel(overrides?: Partial<CommentTestModel>): CommentTestModel {
  return {
    id: 1,
    author: generatePersonTestModel(),
    text: "Looks good.",
    createdAt: new Date().toISOString().replace(/\.\d+/, ""),
    reactions: [],
    ...overrides,
  };
}

export interface LineCommentTestModel extends CommentTestModel {
  reviewId: number | null;
  repliesTo: CommentTestModel["id"] | null;
  path: string;
  line: number;
  isResolved: boolean;
  isHidden: boolean;
}

export function generateLineCommentTestModel(
  overrides?: Partial<LineCommentTestModel>,
): LineCommentTestModel {
  return {
    ...generateCommentTestModel(),
    reviewId: null,
    repliesTo: null,
    path: "src/shoe.ts",
    line: 11,
    isResolved: false,
    isHidden: false,
    ...overrides,
  };
}

export interface MainCommentTestModel {
  title: string;
  picture: string;
  button: { label: string; address: string } | null;
  text: string;
  markdown: string;
}

export interface StatusTestModel {
  sha: string;
  name: string;
  state: string;
  description: string;
}

export interface RunTestModel {
  trigger: string;
  pull: PullNameTestModel;
  commentedAt: string;
  startedBy: string;
  earlierTries: number;
  status: string;
  address: string;
}

export function generateRunTestModel(overrides?: Partial<RunTestModel>): RunTestModel {
  return {
    trigger: "review",
    pull: { repository: "acme/shop", number: 7 },
    commentedAt: "",
    startedBy: "",
    earlierTries: 0,
    status: "in_progress",
    address: "https://run/1",
    ...overrides,
  };
}

export interface FindingTestModel {
  path: string;
  line: number;
  severity: "major" | "moderate" | "nitpick";
  title: string;
  body: string;
  proof: string;
  rule: string;
}

export function generateFindingTestModel(overrides?: Partial<FindingTestModel>): FindingTestModel {
  return {
    path: "src/shoe.ts",
    line: 11,
    severity: "moderate",
    title: "A shoe has no price",
    body: "It isn't set.",
    proof: "`price(shoe)` fails",
    rule: "",
    ...overrides,
  };
}

export interface OutcomeTestModel {
  fixed: number;
  declined: number;
  missed: number;
}

export interface AnswerTestModel {
  rejected: boolean;
  note: string;
  summary: string;
  checked: string[];
  findings: FindingTestModel[];
  fixed: number[];
  replies: { commentId: CommentTestModel["id"]; body: string }[];
  answer: string;
  memory: { organization: string; repository: string; contributor: string };
  outcome: OutcomeTestModel;
}

export function generateAnswerTestModel(overrides?: Partial<AnswerTestModel>): AnswerTestModel {
  return {
    rejected: false,
    note: "Nothing is left.",
    summary: "Sells shoes in the shop.",
    checked: [],
    findings: [],
    fixed: [],
    replies: [],
    answer: "",
    memory: { organization: "", repository: "", contributor: "" },
    outcome: { fixed: 0, declined: 0, missed: 0 },
    ...overrides,
  };
}

export interface DraftTestModel {
  files: { path: string; text: string }[];
  commands: string[];
}

export function generateDraftTestModel(overrides?: Partial<DraftTestModel>): DraftTestModel {
  return { files: [], commands: [], ...overrides };
}

export interface ClaudeCallTestModel {
  args: string[];
  tests: { command: string; exitCode: number; output: string }[];
}

export interface SettingsTestModel {
  reviewEveryPull: boolean;
  maxCodeLines: number;
  maxTestLines?: number | null;
  testFiles?: string[];
  uncountedFiles?: string[];
  maxReviews: number;
  tone: string;
}

export function generateSettingsTestModel(
  overrides?: Partial<SettingsTestModel>,
): SettingsTestModel {
  return { reviewEveryPull: false, maxCodeLines: 500, maxReviews: 10, tone: "Dry.", ...overrides };
}

export interface SettingsFileTestModel {
  defaults: SettingsTestModel;
  repositories: Record<string, Partial<SettingsTestModel>>;
  approved: ApprovalTestModel[];
  optedIn: { login: string; id: number }[];
  guests?: Partial<GuestsTestModel>;
}

export interface GuestsTestModel {
  people: ({ login: string; id: number } & GuestTermsTestModel)[];
  perPull: number;
  perGuest: RateTestModel;
  together: RateTestModel;
}

export interface RateTestModel {
  count: number;
  unit: "hour" | "day" | "week" | "month";
}

export interface GuestTermsTestModel {
  lastDay?: string;
  limit?: RateTestModel;
}

export interface GuestReviewTestModel extends PullNameTestModel {
  guest: number;
  minutesAgo: number;
}

export interface MemoryTestModel {
  about: string;
  text: string;
}

export function generateMemoryTestModel(overrides?: Partial<MemoryTestModel>): MemoryTestModel {
  return { about: "organization", text: "- Be brief.", ...overrides };
}

export interface UsageTestModel {
  seconds: number;
  turns: number;
  cost: number;
  inputTokens: number;
  outputTokens: number;
  models?: string[];
}

export function generateUsageTestModel(overrides?: Partial<UsageTestModel>): UsageTestModel {
  return {
    seconds: 180,
    turns: 20,
    cost: 1.5,
    inputTokens: 900,
    outputTokens: 70,
    models: ["opus"],
    ...overrides,
  };
}

export interface MetricsTestModel extends PullNameTestModel {
  run: string;
  title: string;
  sha: string;
  mode: string;
  status: string;
  finishedAt: string;
  score: number | null;
  findings: object[];
  resolved: number[];
  outcome: OutcomeTestModel;
  usage: UsageTestModel | null;
  trigger?: string;
  startedBy?: string;
  startedAt?: string;
  openedAt?: string;
  author?: string | null;
  failedStep?: "review" | "send" | null;
}

export function generateMetricsTestModel(overrides?: Partial<MetricsTestModel>): MetricsTestModel {
  return {
    repository: "acme/shop",
    number: 7,
    run: "1-1",
    title: "Sell shoes",
    sha: "abc",
    mode: "review",
    status: "done",
    finishedAt: "2026-12-26T10:00:00.000Z",
    score: 3,
    findings: [],
    resolved: [1],
    outcome: { fixed: 0, declined: 0, missed: 0 },
    usage: generateUsageTestModel(),
    ...overrides,
  };
}

export interface PreparationTestModel {
  repository: string;
  steps: string;
}

export function generatePreparationTestModel(
  overrides?: Partial<PreparationTestModel>,
): PreparationTestModel {
  return { repository: "acme/shop", steps: "name: Prepare", ...overrides };
}

export interface CommitTestModel {
  path: string;
  message: string;
  author: { name: string; email: string };
}

export interface SentFindingTestModel extends FindingTestModel {
  number: number;
  commentId: CommentTestModel["id"];
}

export function generateSentFindingTestModel(
  overrides?: Partial<SentFindingTestModel>,
): SentFindingTestModel {
  return { ...generateFindingTestModel(), number: 1, commentId: 31, ...overrides };
}

export interface FieldTestModel {
  label: string;
  value: string | boolean;
  isLocked: boolean;
}

export interface AppManifestTestModel {
  hook_attributes: { url: string };
  callback_urls: string[];
}

export interface SetupTestModel {
  secrets: Record<string, string | undefined>;
  ghCalls: { command: string; input: string }[];
  output: string;
}

export interface SyncPullTestModel {
  title: string;
  files: Record<string, string>;
}

export interface SyncTestModel {
  output: string;
  pull: SyncPullTestModel | null;
}

export interface NodeAnswerTestModel {
  status: number;
  text: string;
  cacheControl: string | undefined;
}
