import { hasRings, pictures } from "./app-info.ts";
import { formatPair } from "./format-comment.ts";
import type { ChangedFile } from "./github.ts";
import type { PullRequest } from "./pull-request.ts";
import type { Finding } from "./result.ts";
import type { SentFinding, Severity } from "./run-metrics.ts";

const SEVERITIES: Severity[] = ["major", "moderate", "nitpick"];

type NumberedFinding = Finding & { number: number };

export class FindingSender {
  private readonly pull: PullRequest;
  private readonly sha: string;

  constructor(pull: PullRequest, sha: string) {
    this.pull = pull;
    this.sha = sha;
  }

  send(findings: Finding[], lastNumber: number): SentFinding[] {
    if (findings.length === 0) {
      return [];
    }

    const numbered = findings
      .map((finding) => ({ ...finding, severity: findSeverity(finding) }))
      .toSorted((a, b) => SEVERITIES.indexOf(a.severity) - SEVERITIES.indexOf(b.severity))
      .map((finding, index) => ({ ...finding, number: lastNumber + index + 1 }));

    const comments = this.review(numbered);

    return numbered.map((finding) => {
      const { number, severity, title, path, line, body, proof, rule } = finding;
      const comment = comments.find(({ body }) => body === formatFinding(finding));

      return {
        number,
        severity,
        title,
        path,
        line,
        body,
        proof,
        rule,
        commentId: comment?.id ?? null,
      };
    });
  }

  private review(findings: NumberedFinding[]) {
    const lines = new Map(
      this.pull.readFiles().map((file) => [file.filename, listDiffLines(file)]),
    );

    const isInDiff = ({ path, line }: Finding) => lines.get(path)?.has(line) === true;

    return this.pull.review(this.sha, {
      body: findings
        .filter((finding) => !isInDiff(finding))
        .map((finding) => `\`${finding.path}:${finding.line}\`\n\n${formatFinding(finding)}`)
        .join("\n\n"),
      comments: findings.filter(isInDiff).map((finding) => {
        const { path, line } = finding;
        return { path, line, side: "RIGHT", body: formatFinding(finding) };
      }),
    });
  }
}

function findSeverity({ severity, proof }: Finding): Severity {
  return severity === "major" && proof === "" ? "moderate" : severity;
}

function formatFinding(finding: NumberedFinding): string {
  const { number, severity, title, body } = finding;

  return [formatSeverity(severity), `**${number}. ${title}**`, body, formatEvidence(finding)]
    .filter((part) => part !== "")
    .join("\n\n");
}

function formatSeverity(severity: Severity): string {
  const name = `${severity[0]?.toUpperCase()}${severity.slice(1)}`;

  if (hasRings) {
    return formatPair({ file: severity, style: `align="middle" height="20" alt="${name}"` });
  }

  return `<img align="middle" height="18" alt="${name}" src="${pictures}/${severity}.png">`;
}

function formatEvidence({ severity, proof, rule }: Finding): string {
  if (proof !== "") {
    return `<details><summary><h6>See reproduction</h6></summary>\n\n${proof}\n\n</details>`;
  }

  if (rule !== "") {
    return `<sub>Asked for in \`${rule}\`</sub>`;
  }

  return severity === "nitpick" ? "" : "<sub>Not tested</sub>";
}

function listDiffLines({ patch = "" }: ChangedFile): Set<number> {
  const lines = new Set<number>();
  let current = 0;

  for (const line of patch.split("\n")) {
    const [, start] = /^@@ -\S+ \+(\d+)/.exec(line) ?? [];

    if (start !== undefined) {
      current = Number(start);
    } else if (!line.startsWith("-") && !line.startsWith("\\")) {
      lines.add(current);
      current += 1;
    }
  }

  return lines;
}
