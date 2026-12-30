import { appInfo, hasRings, pictures } from "./app-info.ts";
import { findScore, isPaused, type Progress } from "./progress.ts";
import { toVerdict } from "./verdict.ts";

type Button = { name: string; file: string; address: string };

type Title = { picture: number | "reading" | "empty"; text: string; button?: Button };

type Pair = { file: string; style: string };

export function formatComment(progress: Progress, pullPath: string): string {
  const score = findScore(progress);
  const paused = isPaused(progress);
  const hasScore = progress.reviews > 0 || progress.isRejected;
  const text = hasScore ? `${toVerdict(score)} · ${score}/5` : "No score yet";
  const note = paused ? explainPause(progress) : progress.note;
  const address = `${appInfo.site}/again/${pullPath}`;

  const button: Button = paused
    ? { name: "Continue", file: "continue", address }
    : { name: "Review again", file: "again", address };

  return join([
    formatTitle({ picture: hasScore ? score : "empty", text, button }),
    formatNote(note),
    formatDetails(progress),
  ]);
}

export function formatRunning(progress: Progress): string {
  const text = hasRings ? "Reviewing · This takes a few minutes" : "Reviewing";
  const start = hasRings ? "" : "This takes a few minutes.";
  const note = progress.reviews === 0 ? start : `The last score was ${findScore(progress)}/5.`;

  return join([
    formatTitle({ picture: "reading", text }),
    formatNote(note),
    formatDetails(progress),
  ]);
}

function formatDetails({ summary, checked }: Progress): string {
  return join([
    summary === "" ? "" : `### 📝 Summary\n\n${summary}`,
    checked.length === 0 ? "" : formatChecks(checked),
  ]);
}

function join(parts: string[]): string {
  return parts.filter((part) => part !== "").join("\n\n");
}

function formatTitle({ picture, text, button }: Title): string {
  const end = button === undefined ? "" : formatButton(button);

  if (hasRings) {
    return `${end}${formatPair({ file: String(picture), style: `height="64" alt="${text}"` })}`;
  }

  const file = picture === "empty" ? "reading" : picture;
  return `## <img align="left" height="72" alt="" src="${pictures}/${file}.png">${end}${text}`;
}

function formatNote(note: string): string {
  return hasRings ? note : `${note}<br clear="left">`;
}

function formatButton({ name, file, address }: Button): string {
  const style = `align="right" height="${hasRings ? 32 : 26}" alt="${name}"`;
  return `<a href="${address}">${formatPair({ file, style })}</a>`;
}

export function formatPair({ file, style }: Pair): string {
  const type = hasRings ? "svg" : "png";
  const dark = `<source media="(prefers-color-scheme: dark)" srcset="${pictures}/${file}-dark.${type}">`;
  return `<picture>${dark}<img ${style} src="${pictures}/${file}-light.${type}"></picture>`;
}

function formatChecks(checked: string[]): string {
  const items = checked.map((check) => `- ${check}`).join("\n");
  return `<details><summary><h3>🔍 What I checked</h3></summary>\n\n${items}\n\n</details>`;
}

function explainPause({ reviews, unreviewedPushes }: Progress): string {
  const pushes =
    unreviewedPushes === 1 ? "The last push isn't" : `The last ${unreviewedPushes} pushes aren't`;

  return `This PR changes often, so I stopped after ${reviews} reviews. ${pushes} reviewed.`;
}
