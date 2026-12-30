import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { SyncPullTestModel, SyncTestModel } from "../glossary.ts";
import { app } from "./github.ts";

const SCRIPT = fileURLToPath(new URL("../../src/sync/index.ts", import.meta.url));
const BRANCH = "update-reviewer";

const PULL = "https://github.com/pull/1";

const GH = `#!/bin/sh
cd "$HOME"
case "$*" in
  "repo clone ${app.repository} "*" -- --quiet --depth 1")
    exec git clone --quiet --depth 1 "file://$HOME/home.git" "$4" ;;
  "pr list -R ${app.repository} --head ${BRANCH} --state open --json url,isCrossRepository")
    echo '[{ "url": "https://github.com/pull/2", "isCrossRepository": true }'
    [ ! -e title ] || echo ', { "url": "${PULL}", "isCrossRepository": false }'
    echo ']' ;;
  "pr create -R ${app.repository} --head ${BRANCH} --title "*" --body "*)
    [ ! -e title ] && git -C home.git rev-parse --quiet --verify ${BRANCH} || exit 1
    printf '%s' "$8" > title ;;
  "pr edit ${PULL} --title "*" --body "*)
    [ ! -e no-edits ] || exit 1
    printf '%s' "$5" > title ;;
  *)
    echo "Unexpected: gh $*" >&2
    exit 1 ;;
esac
`;

type FileChanges = Record<string, string | null>;

type Start = { version: string | undefined; answer: string };

export class Sync {
  private readonly dir = mkdtempSync(path.join(os.tmpdir(), "pr-reviewer-"));
  private readonly engine = path.join(this.dir, "engine-repository");
  private readonly home = path.join(this.dir, "home");

  private readonly env = Object.assign(Object.create(null), {
    PATH: `${this.dir}:${process.env.PATH}`,
    HOME: this.dir,
    TMPDIR: this.dir,
  });

  constructor() {
    const settings =
      "[user]\nname = Admin\nemail = admin@example.com\n[init]\ndefaultBranch = main\n";

    writeFileSync(path.join(this.dir, ".gitconfig"), settings);
    writeFileSync(path.join(this.dir, "gh"), GH, { mode: 0o755 });
    this.writeNames(["Globex"]);

    for (const folder of [this.engine, this.home]) {
      this.runGit(this.dir, ["init", "--quiet", "--bare", `${folder}.git`]);
      this.runGit(this.dir, ["clone", "--quiet", `${folder}.git`, folder]);
    }
  }

  createVersion(changes: FileChanges): string {
    this.saveFiles(this.engine, changes);
    return this.runGit(this.engine, ["rev-parse", "HEAD"]);
  }

  applyToHome(version: string) {
    const files = this.runGit(this.engine, ["ls-tree", "-r", "--name-only", version]).split("\n");
    const contents = files.map((file) => [file, this.readFile(this.engine, `${version}:${file}`)]);
    this.saveFiles(this.home, Object.fromEntries(contents));
  }

  updateHome(changes: FileChanges) {
    this.saveFiles(this.home, changes);
  }

  createHomeBranch(changes: FileChanges) {
    this.runGit(this.home, ["switch", "--quiet", "--create", BRANCH]);
    this.saveFiles(this.home, changes);
    this.runGit(this.home, ["switch", "--quiet", "main"]);
  }

  readHomeBranch(): Record<string, string> {
    const repository = `${this.home}.git`;
    const files = this.runGit(repository, ["ls-tree", "-r", "--name-only", BRANCH]).split("\n");

    return Object.fromEntries(
      files.map((file) => [file, this.readFile(repository, `${BRANCH}:${file}`)]),
    );
  }

  disablePullEdits() {
    writeFileSync(path.join(this.dir, "no-edits"), "");
  }

  enablePullEdits() {
    rmSync(path.join(this.dir, "no-edits"));
  }

  writeNames(names: string[]) {
    const folder = path.join(this.dir, ".config/pr-reviewer");
    mkdirSync(folder, { recursive: true });
    writeFileSync(path.join(folder, "names.txt"), names.join("\n"));
  }

  run({ version, answer }: Start): SyncTestModel {
    const args = version === undefined ? [app.repository] : [app.repository, version];

    const { stdout, stderr } = spawnSync(process.execPath, [SCRIPT, ...args], {
      cwd: this.engine,
      env: this.env,
      encoding: "utf8",
      input: `${answer}\n`,
    });

    return { output: stdout + stderr, pull: this.findPull() };
  }

  [Symbol.dispose]() {
    rmSync(this.dir, { recursive: true });
  }

  private findPull(): SyncPullTestModel | null {
    const title = path.join(this.dir, "title");

    if (!existsSync(title)) {
      return null;
    }

    return { title: readFileSync(title, "utf8"), files: this.readHomeBranch() };
  }

  private saveFiles(folder: string, changes: FileChanges) {
    for (const [name, text] of Object.entries(changes)) {
      const file = path.join(folder, name);

      if (text === null) {
        rmSync(file);
      } else {
        mkdirSync(path.dirname(file), { recursive: true });
        writeFileSync(file, text);
      }
    }

    this.runGit(folder, ["add", "--all"]);
    this.runGit(folder, ["commit", "--quiet", "--message", "Change files"]);
    this.runGit(folder, ["push", "--quiet", "origin", "HEAD"]);
  }

  private readFile(folder: string, file: string): string {
    return this.runGit(folder, ["show", file]);
  }

  private runGit(folder: string, args: string[]): string {
    const { status, stdout, stderr } = spawnSync("git", ["-C", folder, ...args], {
      encoding: "utf8",
      env: this.env,
    });

    if (status !== 0) {
      throw new Error(`git ${args.join(" ")} failed.\n${stderr}`);
    }

    return stdout.trim();
  }
}
