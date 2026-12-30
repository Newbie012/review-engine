import { unpackTar } from "modern-tar";
import { type App, type Octokit, RequestError } from "octokit";
import type { AppInfo } from "../settings/app-info.ts";
import { MEMORY, METRICS, SETTINGS, toMemoryPath } from "../settings/paths.ts";
import { hasFeature } from "../settings/features.ts";
import { findGuests, type Guest, type GuestLimits, type Guests } from "../settings/guests.ts";
import { isOptedIn } from "../settings/people.ts";
import type { RepositoryRole, Role } from "../settings/roles.ts";
import type { Approval, Person, Settings, SettingsFile } from "../settings/settings.ts";
import type { ActiveRun, HomeData, Memory, PastRun } from "./dashboard-data.ts";
import { openInstallation } from "./open-app.ts";

type TreeObject = {
  oid?: string;
  text?: string;
  entries?: { name: string; object: TreeObject }[];
};

type TreesResponse = {
  repository: Record<"settings" | "memory", TreeObject | null>;
};

type RepositoryChange = { repository: string; changes: Partial<Settings>; person: Person };

export type RoleChange =
  { repository: null; role: Role | null } | { repository: string; role: RepositoryRole | null };

type ApprovalChange = { approved: Approval; change: RoleChange; person: Person };

type OptInChange = { person: Person; isOn: boolean; changedBy: Person };

type MemoryChange = { name: string; memory: Memory; person: Person };

type SettingsChange = {
  message: string;
  person: Person;
  change: (settings: SettingsFile) => SettingsFile;
};

type GuestsChange = {
  message: string;
  person: Person;
  change: (guests: Guests) => Partial<Guests>;
};

type ReviewStart = {
  owner: string;
  repository: string;
  number: string;
  trigger: string;
  "commented-at": string;
  "started-by": string;
};

type SavedFile = { path: string; message: string; text: string; sha: string };

type StartedRun = { trigger: string; repository: string; number: number; since: string };

type RepositoryName = { owner: string; repo: string };

type RepositoryFile = { path: string; oid: string; text: string };

export class HomeRepository {
  readonly github: Octokit;
  private readonly address: string;
  private readonly name: RepositoryName;
  private readonly hasGuests: boolean;

  private constructor(github: Octokit, appInfo: AppInfo) {
    const { repository: home } = appInfo;
    this.github = github;
    this.address = `https://github.com/${home}`;
    this.name = splitName(home);
    this.hasGuests = hasFeature(appInfo, "guests");
  }

  static async open(app: App, appInfo: AppInfo): Promise<HomeRepository> {
    const name = splitName(appInfo.repository);
    const { data } = await app.octokit.rest.apps.getRepoInstallation(name);
    return new HomeRepository(await openInstallation(app, data.id), appInfo);
  }

  async startReview(inputs: ReviewStart) {
    await this.github.rest.actions.createWorkflowDispatch({
      ...this.name,
      workflow_id: "review.yml",
      ref: "main",
      inputs,
    });
  }

  async hasRun({ trigger, repository, number, since }: StartedRun): Promise<boolean> {
    const runs = await this.github.paginate(this.github.rest.actions.listWorkflowRuns, {
      ...this.name,
      workflow_id: "review.yml",
      created: `>=${since.slice(0, 19)}Z`,
      per_page: 100,
    });

    return runs.some(({ display_title: title }) => title === `${trigger} ${repository}#${number}`);
  }

  async readAll(): Promise<HomeData> {
    const [{ repository }, runs] = await Promise.all([this.readTrees(), this.readRuns()]);
    const settings: SettingsFile = JSON.parse(repository.settings?.text ?? "");

    return {
      settings,
      runs,
      memories: Object.fromEntries(
        listFiles(repository.memory, "").map(({ path, oid, text }) => {
          return [path.replace(/\.md$/, ""), { text, sha: oid }];
        }),
      ),
    };
  }

  private readTrees(): Promise<TreesResponse> {
    return this.github.graphql<TreesResponse>(
      `query ($owner: String!, $repo: String!) {
        repository(owner: $owner, name: $repo) {
          settings: object(expression: "HEAD:${SETTINGS}") { ${selectFiles(0)} }
          memory: object(expression: "HEAD:${MEMORY}") { ${selectFiles(2)} }
        }
      }`,
      this.name,
    );
  }

  private async readRuns(): Promise<PastRun[]> {
    const { data } = await this.github.rest.repos.downloadTarballArchive({
      ...this.name,
      ref: "HEAD",
      request: { parseSuccessResponseBody: false },
    });

    const archive = data as ReadableStream<BufferSource>;

    const files = await unpackTar(archive.pipeThrough(new DecompressionStream("gzip")), {
      filter: ({ name, type }) => type === "file" && name.split("/")[1] === METRICS,
    });

    return files.map(({ header, data: text }) => ({
      ...JSON.parse(new TextDecoder().decode(text)),
      address: `${this.address}/actions/runs/${toAttempt(header.name)}`,
    }));
  }

  async readSettings(): Promise<SettingsFile> {
    return (await this.readSettingsFile()).settings;
  }

  async findActiveRuns(): Promise<ActiveRun[]> {
    const { data } = await this.github.rest.actions.listWorkflowRuns({
      ...this.name,
      workflow_id: "review.yml",
      per_page: 20,
    });

    const runs = data.workflow_runs.flatMap(
      ({ status, display_title: title, html_url: address }) => {
        const [, trigger, repository, number] = /^(\w+) (\S+)#(\d+)$/.exec(title) ?? [];

        return status === "completed" || trigger === undefined || repository === undefined
          ? []
          : { trigger, repository, number: Number(number), address };
      },
    );

    const toName = ({ repository, number }: ActiveRun) => `${repository}#${number}`;
    return [...new Map(runs.map((run) => [toName(run), run])).values()];
  }

  async saveDefaults(changes: Partial<Settings>, person: Person) {
    await this.changeSettings({
      message: "Change the default settings",
      person,
      change: (settings) => ({
        ...settings,
        defaults: { ...settings.defaults, ...changes },
      }),
    });
  }

  async saveRepository({ repository, changes, person }: RepositoryChange) {
    await this.changeSettings({
      message: `Change the settings of ${repository}`,
      person,
      change: (settings) => {
        const { [repository]: _, ...others } = settings.repositories;
        const isDefault = Object.keys(changes).length === 0;

        return {
          ...settings,
          repositories: isDefault ? others : { ...others, [repository]: changes },
        };
      },
    });
  }

  async addApproval(approved: Person, person: Person) {
    await this.changeSettings({
      message: `Approve ${approved.login}`,
      person,
      change: (settings) => {
        const everyone = settings.approved ?? [];
        const others = everyone.filter(({ id }) => id !== approved.id);
        const current = everyone.find(({ id }) => id === approved.id);
        const added = {
          ...settings,
          approved: [...others, { ...current, ...approved }],
          ...(this.hasGuests &&
            settings.guests && { guests: removeFromGuests(settings.guests, approved) }),
        };

        return current === undefined ? changeOptIn(added, approved, true) : added;
      },
    });
  }

  async saveRole({ approved, change, person }: ApprovalChange) {
    const place = change.repository === null ? "" : ` in ${change.repository}`;

    await this.changeSettings({
      message:
        change.role === null
          ? `Take back the role of ${approved.login}${place}`
          : `Make ${approved.login} ${toNoun(change.role)}${place}`,
      person,
      change: (settings) => ({
        ...settings,
        approved: settings.approved?.map((approval) => {
          return approval.id === approved.id ? changeRole(approval, change) : approval;
        }),
      }),
    });
  }

  async removeApproval(approved: Person, person: Person) {
    await this.changeSettings({
      message: `Remove the approval of ${approved.login}`,
      person,
      change: (settings) => ({
        ...settings,
        approved: settings.approved?.filter(({ id }) => id !== approved.id),
        optedIn: settings.optedIn?.filter(({ id }) => id !== approved.id),
      }),
    });
  }

  async addGuest(guest: Guest, person: Person) {
    await this.changeGuests({
      message: `Add ${guest.login} as a guest`,
      person,
      change: ({ people }) => {
        const current = people.find(({ id }) => id === guest.id);
        const others = people.filter(({ id }) => id !== guest.id);
        return { people: [...others, { ...current, ...guest }] };
      },
    });
  }

  async changeGuest(guest: Guest, person: Person) {
    await this.changeGuests({
      message: `Change ${guest.login} as a guest`,
      person,
      change: ({ people }) => ({
        people: people.map((one) => (one.id === guest.id ? guest : one)),
      }),
    });
  }

  async removeGuest(guest: Person, person: Person) {
    await this.changeGuests({
      message: `Remove ${guest.login} from the guests`,
      person,
      change: ({ people }) => removeFromGuests({ people }, guest),
    });
  }

  async saveGuestLimits(limits: GuestLimits, person: Person) {
    await this.changeGuests({
      message: "Change the limits for guests",
      person,
      change: () => limits,
    });
  }

  private async changeGuests({ message, person, change }: GuestsChange) {
    await this.changeSettings({
      message,
      person,
      change: (settings) => ({
        ...settings,
        guests: { ...settings.guests, ...change(findGuests(settings)) },
      }),
    });
  }

  async saveOptIn({ person, isOn, changedBy }: OptInChange) {
    await this.changeSettings({
      message: `Turn ${isOn ? "on" : "off"} automatic reviews for ${person.login}`,
      person: changedBy,
      change: (settings) => changeOptIn(settings, person, isOn),
    });
  }

  async saveMemory({ name, memory, person }: MemoryChange) {
    await this.commit({
      path: toMemoryPath(name),
      message: `Edit the memory of ${name}`,
      text: `${memory.text.replaceAll("\r\n", "\n").trimEnd()}\n`,
      sha: memory.sha,
      person,
    });
  }

  private async changeSettings({ message, person, change }: SettingsChange) {
    const { settings, sha } = await this.readSettingsFile();
    const text = toText(change(settings));

    if (text !== toText(settings)) {
      await this.commit({ path: SETTINGS, message, text, sha, person });
    }
  }

  async readFile(path: string): Promise<Memory> {
    try {
      const { data } = await this.github.rest.repos.getContent({ ...this.name, path });
      return "content" in data
        ? { text: decode(data.content), sha: data.sha }
        : { text: "", sha: "" };
    } catch (error) {
      if (error instanceof RequestError && error.status === 404) {
        return { text: "", sha: "" };
      }

      throw error;
    }
  }

  async saveFile(file: SavedFile) {
    await this.commit(file);
  }

  private async readSettingsFile(): Promise<{ settings: SettingsFile; sha: string }> {
    const { data } = await this.github.rest.repos.getContent({
      ...this.name,
      path: SETTINGS,
    });

    if (!("content" in data)) {
      throw new Error(`${SETTINGS} is not a file.`);
    }

    return { settings: JSON.parse(decode(data.content)), sha: data.sha };
  }

  private async commit({ path, message, text, sha, person }: SavedFile & { person?: Person }) {
    await this.github.rest.repos.createOrUpdateFileContents({
      ...this.name,
      path,
      message,
      content: encode(text),
      sha: sha === "" ? undefined : sha,
      request: { retries: 0 },
      author: person && {
        name: person.login,
        email: `${person.id}+${person.login}@users.noreply.github.com`,
      },
    });
  }
}

function removeFromGuests(guests: Partial<Guests>, { id }: Person): Partial<Guests> {
  const { people = [] } = guests;
  return { ...guests, people: people.filter((guest) => guest.id !== id) };
}

function changeOptIn(settings: SettingsFile, person: Person, isOn: boolean): SettingsFile {
  if (isOn === isOptedIn(person, settings)) {
    return settings;
  }

  const { login, id } = person;
  const others = (settings.optedIn ?? []).filter((other) => other.id !== id);
  return { ...settings, optedIn: isOn ? [...others, { login, id }] : others };
}

function changeRole(approval: Approval, { repository, role }: RoleChange): Approval {
  const { role: currentRole, repositoryRoles = {}, ...person } = approval;

  const { [repository ?? ""]: _, ...otherRoles } = repositoryRoles;
  const newRole = repository === null ? role : currentRole;

  const newRoles =
    repository === null || role === null ? otherRoles : { ...otherRoles, [repository]: role };

  return {
    ...person,
    ...(newRole != null && { role: newRole }),
    ...(Object.keys(newRoles).length > 0 && { repositoryRoles: newRoles }),
  };
}

function toNoun(role: Role): string {
  return role === "admin" ? "an admin" : `a ${role}`;
}

function selectFiles(depth: number): string {
  const file = "... on Blob { oid text }";

  return depth === 0
    ? file
    : `${file} ... on Tree { entries { name object { ${selectFiles(depth - 1)} } } }`;
}

function listFiles(object: TreeObject | null, path: string): RepositoryFile[] {
  if (object?.oid !== undefined && object.text !== undefined) {
    return [{ path, oid: object.oid, text: object.text }];
  }

  return (object?.entries ?? []).flatMap((entry) => {
    return listFiles(entry.object, path === "" ? entry.name : `${path}/${entry.name}`);
  });
}

function splitName(name: string): RepositoryName {
  const [owner = "", repo = ""] = name.split("/");
  return { owner, repo };
}

function toAttempt(path: string): string {
  const [run, attempt] = path.replace(/^.*\/|\.json$/g, "").split("-");
  return `${run}/attempts/${attempt}`;
}

function toText(settings: SettingsFile): string {
  return `${JSON.stringify(settings, null, 2)}\n`;
}

function encode(text: string): string {
  return btoa(
    Array.from(new TextEncoder().encode(text), (byte) => String.fromCharCode(byte)).join(""),
  );
}

function decode(content: string): string {
  return new TextDecoder().decode(Uint8Array.from(atob(content), (letter) => letter.charCodeAt(0)));
}
