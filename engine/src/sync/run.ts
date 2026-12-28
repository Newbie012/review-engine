import { spawnSync } from "node:child_process";

const MAX_OUTPUT = 100_000_000;

export function runGit(args: string[]): string {
  return run("git", args);
}

export function runGh(args: string[]): string {
  return run("gh", args);
}

function run(program: string, args: string[]): string {
  const { status, stdout, stderr } = spawnSync(program, args, {
    encoding: "utf8",
    maxBuffer: MAX_OUTPUT,
  });

  if (status !== 0) {
    throw new Error(`${program} ${args.join(" ")} failed.\n${stdout}${stderr}`);
  }

  return stdout.trim();
}
