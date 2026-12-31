import { HTTPException } from "hono/http-exception";
import type { App, Octokit } from "octokit";
import type { AppInfo } from "../settings/app-info.ts";
import { isAdmin, isAllowedIn, isOptedIn, listAdmins } from "../settings/people.ts";
import { type Action, can, type Role } from "../settings/roles.ts";
import type { Person, SettingsFile } from "../settings/settings.ts";
import { openAccounts } from "./accounts.ts";
import type {
  ActiveRun,
  Candidate,
  DashboardData,
  GuestCandidate,
  HomeData,
  OpenPull,
} from "./dashboard-data.ts";
import { filterData } from "./filter-data.ts";
import { findRole } from "./find-role.ts";
import { HomeRepository } from "./home-repository.ts";
import { findCandidates } from "./find-candidates.ts";
import { findGuestCandidates } from "./find-guest-candidates.ts";
import type { Apps } from "./open-app.ts";

export type Visit = Apps & { appInfo: AppInfo; person: Person };

type InsiderParts = Omit<Visit, "internalApp"> & {
  home: HomeRepository;
  settings: SettingsFile;
};

type Installed = { github: Octokit; isArchived: boolean };

type AppParts = { app: App; appInfo: AppInfo };

type InstalledData = Pick<DashboardData, "repositories" | "openPulls"> & {
  roles: Map<string, Role>;
};

type DashboardParts = InstalledData & { data: HomeData; activeRuns: ActiveRun[] };

export class Insider {
  readonly person: Person;
  readonly appInfo: AppInfo;
  readonly settings: SettingsFile;
  readonly app: App;
  private readonly home: HomeRepository;

  private constructor({ app, appInfo, person, home, settings }: InsiderParts) {
    this.person = person;
    this.appInfo = appInfo;
    this.app = app;
    this.home = home;
    this.settings = settings;
  }

  static async find(visit: Visit): Promise<Insider | null> {
    return Insider.enter(visit, await HomeRepository.open(visit.internalApp, visit.appInfo));
  }

  static async readDashboard(visit: Visit): Promise<DashboardData | null> {
    const opening = HomeRepository.open(visit.internalApp, visit.appInfo);
    const mapping = mapInstalled(visit);
    const reading = opening.then((home) => {
      return Promise.all([home.readAll(), home.findActiveRuns()]);
    });

    mapping.catch(() => {});
    reading.catch(() => {});

    const insider = await Insider.enter(visit, await opening);

    if (insider === null) {
      return null;
    }

    const [installed, [data, activeRuns]] = await Promise.all([
      mapping.then((installed) => insider.findInstalled(installed)),
      reading,
    ]);

    return insider.toDashboard({ ...installed, data, activeRuns });
  }

  private static async enter(
    { app, appInfo, person }: Visit,
    home: HomeRepository,
  ): Promise<Insider | null> {
    const settings = await home.readSettings();

    return isAllowedIn(person, { appInfo, settings })
      ? new Insider({ app, appInfo, person, home, settings })
      : null;
  }

  private get isAdmin(): boolean {
    return isAdmin(this.person, this);
  }

  openShared(action: Action) {
    requireRole(this.isAdmin ? "admin" : null, action);
    return { github: this.home.github, home: this.home };
  }

  async saveOptIn(isOn: boolean) {
    await this.home.saveOptIn({ person: this.person, isOn, changedBy: this.person });
  }

  async openRepository(repository: string, action: Action) {
    const github = (await mapInstalled(this)).get(repository)?.github;
    const role = github === undefined ? null : await this.findRole(github, repository);

    if (github === undefined || role === null) {
      throw new HTTPException(404, {
        message: "The app isn't installed in this repository, or you can't open it.",
      });
    }

    requireRole(role, action);
    return { github, home: this.home };
  }

  async listCandidates(): Promise<Candidate[]> {
    requireRole(this.isAdmin ? "admin" : null, "approve people");
    const installed = await mapInstalled(this);

    const people = await Promise.all(
      [...installed].map(([repository, { github }]) => findCandidates(github, repository)),
    );

    return [...new Map(people.flat().map((person) => [person.id, person])).values()];
  }

  async listGuestCandidates(): Promise<GuestCandidate[]> {
    requireRole(this.isAdmin ? "admin" : null, "approve people");
    const installed = [...(await mapInstalled(this))].filter(([, { isArchived }]) => !isArchived);

    const people = await Promise.all(
      installed.map(([repository, { github }]) => findGuestCandidates(github, repository)),
    );

    const candidates = new Map<number, GuestCandidate>();

    for (const person of people.flat()) {
      const commits = person.commits + (candidates.get(person.id)?.commits ?? 0);
      candidates.set(person.id, { ...person, commits });
    }

    return [...candidates.values()].sort((one, other) => other.commits - one.commits);
  }

  private async findInstalled(installed: Map<string, Installed>): Promise<InstalledData> {
    const roles = await this.findRoles(installed);
    const active = [...installed].filter(([repository, { isArchived }]) => {
      return roles.has(repository) && !isArchived;
    });

    return {
      roles,
      repositories: active.map(([repository]) => repository),
      openPulls: await findOpenPulls(
        active.map(([repository, { github }]) => [repository, github]),
      ),
    };
  }

  private toDashboard({
    roles,
    repositories,
    openPulls,
    data,
    activeRuns,
  }: DashboardParts): DashboardData {
    return {
      login: this.person.login,
      home: this.appInfo.repository,
      admins: listAdmins(this),
      isAdmin: this.isAdmin,
      isOptedIn: isOptedIn(this.person, this.settings),
      roles: Object.fromEntries(roles),
      repositories,
      openPulls,
      ...filterData({
        data,
        activeRuns,
        login: this.person.login,
        isAdmin: this.isAdmin,
        roles,
        appInfo: this.appInfo,
      }),
    };
  }

  private async findRoles(installed: Map<string, Installed>): Promise<Map<string, Role>> {
    const roles = await Promise.all(
      [...installed].map(async ([repository, { github }]) => {
        const role = await this.findRole(github, repository);
        return role === null ? [] : [[repository, role] as const];
      }),
    );

    return new Map(roles.flat());
  }

  private findRole(github: Octokit, repository: string): Promise<Role | null> {
    const { person, appInfo, settings } = this;
    return findRole({ github, person, appInfo, settings, repository });
  }
}

async function mapInstalled({ app, appInfo }: AppParts): Promise<Map<string, Installed>> {
  const accounts = await openAccounts(app, appInfo);

  const installed = await Promise.all(
    accounts.map(async (github) => {
      const repositories = await github.paginate(
        github.rest.apps.listReposAccessibleToInstallation,
        { per_page: 100 },
      );

      return repositories.map(({ full_name, archived }) => {
        return [full_name, { github, isArchived: archived }] as const;
      });
    }),
  );

  return new Map(installed.flat());
}

function requireRole(role: Role | null, action: Action) {
  if (!can(role, action)) {
    throw new HTTPException(403, { message: `Your role doesn't let you ${action}.` });
  }
}

async function findOpenPulls(repositories: [string, Octokit][]): Promise<OpenPull[]> {
  const pulls = await Promise.all(
    repositories.map(async ([repository, github]) => {
      const [owner = "", repo = ""] = repository.split("/");

      const open = await github.paginate(github.rest.pulls.list, {
        owner,
        repo,
        state: "open",
        per_page: 100,
      });

      return open.map(({ number, title, user, draft, head, created_at }) => ({
        repository,
        number,
        title,
        author: user?.login ?? "ghost",
        sha: head.sha,
        isDraft: draft === true,
        isFork: head.repo?.full_name !== repository,
        openedAt: created_at,
      }));
    }),
  );

  return pulls.flat();
}
