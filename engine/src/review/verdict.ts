const VERDICTS = [
  "Needs a rethink",
  "Don't merge yet",
  "Needs a fix",
  "Only nitpicks left",
  "Good to merge",
];

export function toVerdict(score: number): string {
  return VERDICTS[score - 1] ?? "";
}
