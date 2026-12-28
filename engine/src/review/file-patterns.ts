const WILDCARDS: Record<string, string> = {
  "**/": "(?:.*/)?",
  "/**": "/.*",
  "**": ".*",
  "*": "[^/]*",
  "?": "[^/]",
};

const SPECIAL_PARTS = /(\\.|\*\*\/|\/\*\*$|\*\*|\*|\?|\[[!^]?\]?[^\]]*\])/;

export function isInPatterns(filename: string, patterns: string[]): boolean {
  return patterns.some((pattern) => {
    return toParents(filename).some((path) => matchPattern(path, pattern));
  });
}

export function isMarkedAsGenerated(filename: string, attributes: string): boolean {
  const marks = attributes
    .split("\n")
    .map((line) => line.trim().split(/\s+/))
    .filter(([pattern = ""]) => pattern !== "" && !pattern.startsWith("#"))
    .filter(([pattern = ""]) => matchPattern(filename, pattern))
    .flatMap(([, ...marks]) => marks)
    .filter((mark) => /^-?linguist-generated(=|$)/.test(mark));

  return ["linguist-generated", "linguist-generated=true"].includes(marks.at(-1) ?? "");
}

function toParents(filename: string): string[] {
  const parts = filename.split("/");

  return parts.map((_, index) => parts.slice(0, index + 1).join("/"));
}

function matchPattern(filename: string, pattern: string): boolean {
  try {
    return toRegExp(pattern).test(filename);
  } catch {
    return false;
  }
}

function toRegExp(pattern: string): RegExp {
  const isAnywhere = !pattern.slice(0, -1).includes("/");
  const path = pattern.replace(/^\//, "");
  const parts = path.split(SPECIAL_PARTS).map(toExpression);

  return new RegExp(
    `^${isAnywhere ? "(?:.*/)?" : ""}${parts.join("")}${path.endsWith("/") ? ".*" : ""}$`,
  );
}

function toExpression(part: string): string {
  const [, not, letters] = /^\[([!^]?)(.+)\]$/.exec(part) ?? [];

  if (letters !== undefined) {
    return `(?!/)[${not === "" ? "" : "^"}${letters.replace(/[[\]\\^]/g, "\\$&")}]`;
  }

  return WILDCARDS[part] ?? part.replace(/^\\(?=.)/, "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
