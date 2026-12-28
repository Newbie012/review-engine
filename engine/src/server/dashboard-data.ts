import type { RunMetrics } from "../review/run-metrics.ts";
import type { Role } from "../settings/roles.ts";
import type { SettingsFile } from "../settings/settings.ts";

export type Memory = { text: string; sha: string };

export type ActiveRun = {
  trigger: string;
  repository: string;
  number: number;
  address: string;
};

export type PastRun = RunMetrics & { address: string };

export type OpenPull = {
  repository: string;
  number: number;
  title: string;
  author: string;
  sha: string;
  isDraft: boolean;
  isFork: boolean;
  openedAt: string;
};

export type HomeData = {
  settings: SettingsFile;
  runs: PastRun[];
  memories: Record<string, Memory>;
};

export type DashboardData = HomeData & {
  home: string;
  admins: string[];
  login: string;
  isAdmin: boolean;
  isOptedIn: boolean;
  roles: Record<string, Role>;
  repositories: string[];
  prepared: string[];
  openPulls: OpenPull[];
  activeRuns: ActiveRun[];
};
