import { Fragment } from "react";

const FENCE = /```\w*\n([\s\S]*?)```/;
const INLINE = /(`[^`]+`|\*\*[^*]+\*\*)/;

type MarkdownProps = { text: string };

export function Markdown({ text }: MarkdownProps) {
  return text.split(FENCE).map((part, index) => {
    return index % 2 === 1 ? (
      <CodeBlock key={index} text={part} />
    ) : (
      <Fragment key={index}>
        {part
          .split(/\n{2,}/)
          .filter((paragraph) => paragraph.trim() !== "")
          .map((paragraph) => {
            return (
              <p key={paragraph} className="text-pretty whitespace-pre-line">
                <InlineMarkdown text={paragraph.trim()} />
              </p>
            );
          })}
      </Fragment>
    );
  });
}

type InlineMarkdownProps = { text: string };

export function InlineMarkdown({ text }: InlineMarkdownProps) {
  return text.split(INLINE).map((part, index) => {
    if (part.startsWith("`")) {
      return (
        <code key={index} className="font-mono text-[0.92em]">
          {part.slice(1, -1)}
        </code>
      );
    }

    return part.startsWith("**") ? (
      <strong key={index} className="font-medium text-foreground">
        {part.slice(2, -2)}
      </strong>
    ) : (
      part
    );
  });
}

type CodeBlockProps = { text: string };

function CodeBlock({ text }: CodeBlockProps) {
  return (
    <pre className="overflow-x-auto rounded-lg border bg-wash px-3.5 py-3 font-mono text-xs leading-5 text-foreground">
      {text.trimEnd()}
    </pre>
  );
}
