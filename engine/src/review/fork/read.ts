import { writeJson } from "../actions.ts";
import reviewSchema from "../schema.json" with { type: "json" };
import type { Draft } from "./draft.ts";
import { askReader } from "./reader.ts";

const text = { type: "string" };

const draftSchema = {
  type: "object",
  additionalProperties: false,
  required: ["review", "files", "commands"],
  properties: {
    review: reviewSchema,
    files: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["path", "text"],
        properties: { path: text, text },
      },
    },
    commands: { type: "array", maxItems: 6, items: text },
  },
};

const { answer, usage } = askReader<Draft>("This is the first step: read the PR.", draftSchema);

writeJson("usage", usage);

if (answer.commands.length === 0) {
  writeJson("result", answer.review);
} else {
  writeJson("draft", answer);
}
