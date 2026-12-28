import { useState } from "react";
import type { Memory } from "../../server/dashboard-data.ts";
import { SaveResult } from "@/components/settings-form";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { saveMemory } from "@/lib/api";
import { useSave } from "@/lib/dashboard";

type MemoryEditorProps = { name: string; memory: Memory; onClose: () => void };

export function MemoryEditor({ name, memory, onClose }: MemoryEditorProps) {
  const [draft, setDraft] = useState(memory);
  const { mutate, isPending, error } = useSave((changed: Memory) => saveMemory(name, changed));

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        mutate(draft, { onSuccess: onClose });
      }}
    >
      <Textarea
        autoFocus
        aria-label="Rules"
        value={draft.text}
        placeholder="- One rule per line."
        className="min-h-112 px-4 py-3 font-mono text-xs leading-5"
        onChange={({ target }) => setDraft({ ...draft, text: target.value })}
      />
      <div className="mt-4 flex items-center gap-3">
        <Button type="submit" disabled={isPending || draft.text === memory.text}>
          {isPending ? "Saving…" : "Save"}
        </Button>
        <Button type="button" variant="ghost" onClick={onClose}>
          Cancel
        </Button>
        <SaveResult isSaved={false} error={error} />
      </div>
    </form>
  );
}
