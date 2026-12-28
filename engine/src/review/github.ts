import { spawnSync } from "node:child_process";
import { stopWithError } from "./actions.ts";

export type ChangedFile = {
  filename: string;
  additions: number;
  deletions: number;
  status: string;
  patch?: string;
};

const CONFLICT = /"status": ?"409"|\\"sha\\" wasn't supplied/;

type Request = { method: "POST" | "PUT" | "PATCH"; route: string; body: unknown };

export class GitHubRepository {
  readonly name: string;

  constructor(name: string) {
    this.name = name;
  }

  read<T>(route: string): T {
    return JSON.parse(this.run([this.toPath(route)]));
  }

  find<T>(route: string): T | null {
    const result = runGh([this.toPath(route)]);
    const isMissing = result.status !== 0 && /"status": ?"404"/.test(result.stdout);
    return isMissing ? null : JSON.parse(readOutput(result, route));
  }

  findFile(path: string): string | null {
    const file = this.find<{ content: string }>(`contents/${path}`);
    return file && Buffer.from(file.content, "base64").toString();
  }

  readPages<T>(route: string): T[] {
    return JSON.parse(
      this.run(["--paginate", "--slurp", `${this.toPath(route)}?per_page=100`]),
    ).flat();
  }

  send<T>({ method, route, body }: Request): T {
    return JSON.parse(
      this.run(["--method", method, this.toPath(route), "--input", "-"], JSON.stringify(body)),
    );
  }

  save(route: string, body: unknown): boolean {
    const args = ["--method", "PUT", this.toPath(route), "--input", "-"];
    const result = runGh(args, JSON.stringify(body));

    if (result.status !== 0 && CONFLICT.test(result.stdout)) {
      return false;
    }

    readOutput(result, route);
    return true;
  }

  startWorkflow(file: string, inputs: Record<string, string>) {
    const route = this.toPath(`actions/workflows/${file}/dispatches`);
    const body = JSON.stringify({ ref: "main", inputs });
    this.run(["--method", "POST", route, "--input", "-"], body);
  }

  delete(route: string) {
    this.run(["--method", "DELETE", this.toPath(route)]);
  }

  query<T>(query: string): T {
    return JSON.parse(this.run(["graphql", "-f", `query=${query}`]));
  }

  private toPath(route: string): string {
    return `repos/${this.name}/${route}`;
  }

  private run(args: string[], input?: string): string {
    return readOutput(runGh(args, input), args.join(" "));
  }
}

function runGh(args: string[], input?: string) {
  return spawnSync("gh", ["api", ...args], {
    encoding: "utf8",
    input,
    maxBuffer: 64 * 1024 * 1024,
  });
}

type GhResult = { status: number | null; stdout: string; stderr: string };

function readOutput({ status, stdout, stderr }: GhResult, request: string): string {
  return status === 0 ? stdout : stopWithError(`gh api ${request} failed: ${stderr.trim()}`);
}
