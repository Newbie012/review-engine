import { appendFileSync } from "node:fs";

export function readRequiredEnv(name: string): string {
  return process.env[name] ?? stopWithError(`${name} is not set.`);
}

export function writeOutput(name: string, value: string) {
  appendFileSync(readRequiredEnv("GITHUB_OUTPUT"), `${name}=${value}\n`);
}

export function writeJson(name: string, value: unknown) {
  writeOutput(name, JSON.stringify(value).replaceAll("://", ":\\/\\/"));
}

export function stopWithError(message: string): never {
  console.error(`::error::${message}`);
  process.exit(1);
}
