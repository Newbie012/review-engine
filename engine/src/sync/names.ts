import { existsSync, readFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { runGit } from "./run.ts";
import { PARTS } from "./versions.ts";

const NAMES_FILE = path.join(os.homedir(), ".config/pr-reviewer/names.txt");

export function checkNames(commit: string) {
  const names = readNames();
  const list = runGit(["ls-tree", "-r", "-z", "--name-only", commit, "--", ...PARTS]);
  const files = list.split("\0").filter((file) => file !== "");
  const places = files.flatMap((file) => findPlaces({ commit, file, names }));

  if (places.length > 0) {
    throw new Error(`This version has names from ${NAMES_FILE}:\n${places.join("\n")}`);
  }
}

type Search = { commit: string; file: string; names: string[] };

function findPlaces({ commit, file, names }: Search): string[] {
  const lines = runGit(["show", `${commit}:${file}`]).split("\n");
  const places = lines.map((line, index) => ({ text: line, place: `${file}:${index + 1}` }));

  return [{ text: file, place: file }, ...places]
    .filter(({ text }) => names.some((name) => toPlainText(text).includes(name)))
    .map(({ place }) => place);
}

function readNames(): string[] {
  const text = existsSync(NAMES_FILE) ? readFileSync(NAMES_FILE, "utf8") : "";
  const lines = text.split("\n").map((line) => toPlainText(line.trim()));
  const names = lines.filter((line) => line !== "");

  if (names.length === 0) {
    throw new Error(
      `Put the names that no other organization may see in ${NAMES_FILE}, each on its own line.`,
    );
  }

  return names;
}

function toPlainText(text: string): string {
  return text.normalize("NFC").toLowerCase();
}
