import type { Settings } from "../settings/settings.ts";
import { isMarkedAsGenerated, isInPatterns } from "./file-patterns.ts";
import type { ChangedFile } from "./github.ts";

type SizedPull = { files: ChangedFile[]; attributes: string; settings: Settings };

type Excess = { size: string; limit: number };

export function findExcess({ files, attributes, settings }: SizedPull): Excess | null {
  const { maxCodeLines, maxTestLines, testFiles, uncountedFiles } = settings;

  const counted = files.filter(({ filename, status }) => {
    const isUncounted =
      isInPatterns(filename, uncountedFiles) || isMarkedAsGenerated(filename, attributes);

    return status !== "removed" && !isUncounted;
  });

  const isTest = ({ filename }: ChangedFile) => isInPatterns(filename, testFiles);
  const codeLines = countLines(counted.filter((file) => !isTest(file)));
  const testLines = countLines(counted.filter(isTest));

  if (codeLines > maxCodeLines) {
    return { size: `${codeLines} lines of code`, limit: maxCodeLines };
  }

  return maxTestLines !== null && testLines > maxTestLines
    ? { size: `${testLines} lines of tests`, limit: maxTestLines }
    : null;
}

function countLines(files: ChangedFile[]): number {
  return files.reduce((total, { additions, deletions }) => total + additions + deletions, 0);
}
