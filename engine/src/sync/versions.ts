import { runGit } from "./run.ts";

export const PARTS = ["engine", ".github/workflows"];

export type Version = { commit: string; files: Map<string, string> };

export function readVersion(name: string): Version {
  const commit = runGit(["log", "-1", "--format=%H", name, "--", ...PARTS]);
  const files = listFiles({ folder: ".", commit });

  if (!files.has("engine")) {
    throw new Error(`${name} has no engine/ folder, so it can't be a version.`);
  }

  return { commit, files };
}

function findVersion(folder: string): Version {
  const files = listFiles({ folder, commit: "HEAD" });

  if (!files.has("engine")) {
    throw new Error(
      "The repository has no engine/ folder. Set it up first, as engine/docs/set-up.md says.",
    );
  }

  const commits = runGit(["rev-list", "--all", "--", ...PARTS]).split("\n");
  const versions = commits.map((commit) => ({ commit, files: listFiles({ folder: ".", commit }) }));

  const [version] = versions
    .filter((version) => version.files.has("engine") && hasFiles(files, version.files))
    .sort((one, other) => other.files.size - one.files.size);

  if (version === undefined) {
    throw new Error(
      "The engine there isn't a version from here, so someone changed it. Make that change here first, and undo it there.",
    );
  }

  return version;
}

type Update = { folder: string; to: Version };

export function findReplacedVersion({ folder, to }: Update): Version {
  const from = findVersion(folder);
  const files = listFiles({ folder, commit: "HEAD" });
  const own = [...to.files.keys()].filter((file) => files.has(file) && !from.files.has(file));

  if (own.length > 0) {
    throw new Error(`It has its own ${own.join(" and ")}, which this version would replace.`);
  }

  return from;
}

export function formatVersion({ commit }: Version): string {
  return runGit(["show", "--no-patch", "--format=%h of %cs", commit]);
}

type Place = { folder: string; commit: string };

function listFiles({ folder, commit }: Place): Map<string, string> {
  const args = ["ls-tree", "-z", "--full-tree", commit, "engine", ".github/workflows/"];
  const lines = runGit(["-C", folder, ...args]).split("\0");

  return new Map(
    lines
      .filter((line) => line !== "")
      .map((line) => {
        const [content = "", file = ""] = line.split("\t");
        return [file, content];
      }),
  );
}

function hasFiles(files: Map<string, string>, wanted: Map<string, string>): boolean {
  return [...wanted].every(([file, content]) => files.get(file) === content);
}
