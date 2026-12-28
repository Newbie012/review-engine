export const ORGANIZATION = "organization";
export const CONTRIBUTORS = "contributors/";

export type Rule = { lead: string; rest: string; pulls: string[] };

export type MemorySection = { title: string; rules: Rule[] };

export function parseMemory(text: string): MemorySection[] {
  const [start = "", ...parts] = text.split(/^## /m);

  const sections = parts.map((part) => {
    const [title = "", ...lines] = part.split("\n");
    return { title, rules: toRules(lines) };
  });

  return [{ title: "Rules", rules: toRules(start.split("\n")) }, ...sections].filter(
    ({ rules }) => rules.length > 0,
  );
}

function toRules(lines: string[]): Rule[] {
  return lines.filter((line) => line.startsWith("- ")).map(toRule);
}

function toRule(line: string): Rule {
  const [, text = "", pulls = ""] =
    /^- (.*?)(?: \(([\w./-]*#\d+(?:, [\w./-]*#\d+)*)\)\.?)?$/.exec(line) ?? [];

  const [lead = "", ...rest] = text.split(/(?<=[.?!]) (?=[A-Z`"])/);

  return {
    lead: lead.replace(/\.$/, ""),
    rest: rest.length === 0 ? "" : `${rest.join(" ").replace(/\.$/, "")}.`,
    pulls: pulls === "" ? [] : pulls.split(", "),
  };
}
