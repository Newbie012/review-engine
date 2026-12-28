import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { setTimeout } from "node:timers/promises";
import { stripVTControlCharacters } from "node:util";
import { readRequiredEnv, writeJson } from "../actions.ts";
import type { Draft, TestRun } from "./draft.ts";

const MINUTE = 60_000;
const OUTPUT_LENGTH = 8_000;

const { files, commands }: Draft = JSON.parse(readRequiredEnv("DRAFT"));

await waitForPreparation();

for (const file of files) {
  const target = path.join("pr", file.path.replace(/^pr\//, ""));
  mkdirSync(path.dirname(target), { recursive: true });
  writeFileSync(target, file.text);
}

writeJson("tests", commands.map(runTest));

async function waitForPreparation() {
  const deadline = Date.now() + 10 * MINUTE;
  const isRunning = () => existsSync("context/prepare.log") && !existsSync("context/prepared.txt");

  while (isRunning() && Date.now() < deadline) {
    await setTimeout(1000);
  }
}

function runTest(command: string): TestRun {
  console.log(`$ ${command}`);

  const { status, stdout, stderr } = spawnSync("bash", ["-c", command], {
    cwd: "pr",
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
    timeout: 3 * MINUTE,
  });

  const output = stripVTControlCharacters(stdout + stderr);
  console.log(output);
  return { command, exitCode: status, output: output.slice(-OUTPUT_LENGTH) };
}
