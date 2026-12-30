import type { Guests } from "./guests.ts";
import type { RepositoryRole, Role } from "./roles.ts";

export type Settings = {
  reviewEveryPull: boolean;
  maxCodeLines: number;
  maxTestLines: number | null;
  testFiles: string[];
  uncountedFiles: string[];
  maxReviews: number;
  tone: string;
};

export type Person = { login: string; id: number };

export type Approval = Person & {
  role?: Role;
  repositoryRoles?: Record<string, RepositoryRole>;
};

export type SettingsFile = {
  defaults: Partial<Settings>;
  repositories: Record<string, Partial<Settings>>;
  approved?: Approval[] | undefined;
  optedIn?: Person[] | undefined;
  guests?: Partial<Guests> | undefined;
};

export const LIMITS = {
  maxCodeLines: 10_000,
  maxTestLines: 100_000,
  maxReviews: 100,
  toneLength: 300,
  patterns: 100,
  patternLength: 200,
};

export const INITIAL_SETTINGS: Settings = {
  reviewEveryPull: false,
  maxCodeLines: 500,
  maxTestLines: null,
  testFiles: [
    "test/",
    "tests/",
    "__tests__/",
    "fixtures/",
    "*.spec.*",
    "*.test.*",
    "*_spec.*",
    "*_test.*",
  ],
  uncountedFiles: [
    "docs/",
    "generated/",
    "vendor/",
    "__snapshots__/",
    ".changeset/",
    ".agents/",
    "*.md",
    "*.mdx",
    "*.sql",
    "*.json",
    "*.snap",
    "*.lock",
    "*.sum",
    "*-lock.yaml",
  ],
  maxReviews: 10,
  tone: "Plain and brief.",
};

export function findSettings(
  { defaults, repositories }: SettingsFile,
  repository: string,
): Settings {
  return { ...INITIAL_SETTINGS, ...defaults, ...repositories[repository] };
}

export function readChanges(value: unknown): Partial<Settings> | null {
  const {
    reviewEveryPull,
    maxCodeLines,
    maxTestLines,
    testFiles,
    uncountedFiles,
    maxReviews,
    tone,
  } = Object(value);

  const isValid =
    (reviewEveryPull === undefined || typeof reviewEveryPull === "boolean") &&
    isCount(maxCodeLines, LIMITS.maxCodeLines) &&
    (maxTestLines === null || isCount(maxTestLines, LIMITS.maxTestLines)) &&
    isPatternList(testFiles) &&
    isPatternList(uncountedFiles) &&
    isCount(maxReviews, LIMITS.maxReviews) &&
    isText(tone, LIMITS.toneLength);

  if (!isValid) {
    return null;
  }

  return {
    ...(reviewEveryPull !== undefined && { reviewEveryPull }),
    ...(maxCodeLines !== undefined && { maxCodeLines }),
    ...(maxTestLines !== undefined && { maxTestLines }),
    ...(testFiles !== undefined && { testFiles: readPatterns(testFiles) }),
    ...(uncountedFiles !== undefined && { uncountedFiles: readPatterns(uncountedFiles) }),
    ...(maxReviews !== undefined && { maxReviews }),
    ...(tone !== undefined && { tone: tone.replace(/\s+/g, " ").trim() }),
  };
}

function isCount(value: unknown, limit: number): boolean {
  const isPossible = Number.isInteger(value) && Number(value) >= 1 && Number(value) <= limit;
  return value === undefined || isPossible;
}

function isPatternList(value: unknown): boolean {
  const isPossible =
    Array.isArray(value) &&
    value.length <= LIMITS.patterns &&
    value.every((pattern) => {
      return typeof pattern === "string" && pattern.length <= LIMITS.patternLength;
    });

  return value === undefined || isPossible;
}

function readPatterns(patterns: string[]): string[] {
  return patterns.map((pattern) => pattern.trim()).filter((pattern) => pattern !== "");
}

function isText(value: unknown, limit: number): boolean {
  const isPossible = typeof value === "string" && value.trim() !== "" && value.length <= limit;
  return value === undefined || isPossible;
}
