import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { createInterface } from "node:readline/promises";
import { checkNames } from "./names.ts";
import { runGh, runGit } from "./run.ts";
import { findReplacedVersion, formatVersion, PARTS, readVersion } from "./versions.ts";

const BRANCH = "update-reviewer";

type FoundPull = { url: string; isCrossRepository: boolean };

const [home, name = "origin/main"] = process.argv.slice(2);

if (home === undefined) {
  throw new Error("Say which home repository to update: pnpm run sync owner/name [version]");
}

runGit(["fetch", "--quiet", "origin"]);
const to = readVersion(name);
checkNames(to.commit);

const folder = mkdtempSync(path.join(os.tmpdir(), "pr-reviewer-sync-"));
process.on("exit", () => rmSync(folder, { recursive: true, force: true }));

const openPull = findOpenPull(home);
runGh(["repo", "clone", home, folder, "--", "--quiet", "--depth", "1"]);
const homeVersion = findReplacedVersion({ folder, to });
openBranch();
const from = openPull === undefined ? homeVersion : findReplacedVersion({ folder, to });
updateFiles();

const changes = runGit(["-C", folder, "diff", "--cached", "--stat=100"]);

if (changes === "") {
  console.log(`${openPull ?? home} already has version ${formatVersion(to)}.`);
} else {
  console.log(changes);
  console.log(`\nFrom version ${formatVersion(from)} to ${formatVersion(to)}.`);

  const isWanted = await requestYes();

  if (isWanted) {
    console.log(sendPull(home));
  } else {
    console.log("Nothing was sent.");
  }
}

function findOpenPull(home: string): string | undefined {
  const filters = ["--head", BRANCH, "--state", "open", "--json", "url,isCrossRepository"];
  const pulls: FoundPull[] = JSON.parse(runGh(["pr", "list", "-R", home, ...filters]));
  return pulls.find(({ isCrossRepository }) => !isCrossRepository)?.url;
}

function openBranch() {
  const branch = runGit(["-C", folder, "ls-remote", "--heads", "origin", `refs/heads/${BRANCH}`]);

  if (branch !== "" && openPull === undefined) {
    throw new Error(
      `It still has the branch ${BRANCH}, without an open PR. Look at what's on it, delete it and run this again.`,
    );
  }

  if (openPull !== undefined) {
    runGit(["-C", folder, "fetch", "--quiet", "--depth", "1", "origin", BRANCH]);
    runGit(["-C", folder, "checkout", "--quiet", "FETCH_HEAD"]);
  }
}

function updateFiles() {
  runGit(["-C", folder, "fetch", "--quiet", "--no-tags", process.cwd(), to.commit]);
  runGit(["-C", folder, "rm", "-r", "--quiet", "--", ...from.files.keys()]);
  runGit(["-C", folder, "checkout", "--quiet", to.commit, "--", ...PARTS]);
}

async function requestYes(): Promise<boolean> {
  const terminal = createInterface({ input: process.stdin, output: process.stdout });
  const answer = await terminal.question(`Send this to ${home} as a PR? (y/N) `);
  terminal.close();
  return answer.trim().toLowerCase() === "y";
}

function sendPull(home: string): string {
  const version = formatVersion(to);
  const title = `chore: update the reviewer to ${version}`;

  const body = [
    `Brings version ${version} of the reviewer: \`engine/\` and its workflows. Settings, memory and metrics stay as they are.`,
    "Workflows and reviews change with the merge, and the server with its next deploy.",
    "Don't change these files here, or the next update stops. To go back, revert this PR.",
  ].join("\n\n");

  const description = ["--title", title, "--body", body];

  runGit(["-C", folder, "commit", "--quiet", "-m", title]);

  if (openPull !== undefined) {
    runGh(["pr", "edit", openPull, ...description]);
    sendBranch();
    return openPull;
  }

  sendBranch();
  return runGh(["pr", "create", "-R", home, "--head", BRANCH, ...description]);
}

function sendBranch() {
  runGit(["-C", folder, "push", "--quiet", "origin", `HEAD:refs/heads/${BRANCH}`]);
}
