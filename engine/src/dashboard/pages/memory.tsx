import { PencilSimpleIcon } from "@phosphor-icons/react";
import { useState } from "react";
import { MemoryChoice, TextFilter } from "@/components/filters";
import { MemoryEditor } from "@/components/memory-editor";
import { PageHead } from "@/components/page-head";
import { RuleTabs } from "@/components/rule-tabs";
import { Button } from "@/components/ui/button";
import { useDashboard } from "@/lib/dashboard";
import { CONTRIBUTORS, ORGANIZATION, parseMemory } from "@/lib/memory";
import { useCanEditMemory, useMemoryNames } from "@/lib/roles";
import { usePageSearch, useRepository } from "@/lib/search";

const NOTHING = { text: "", sha: "" };

export function MemoryPage() {
  const { memory: chosen } = usePageSearch();
  const repository = useRepository();
  const names = useMemoryNames();
  const [first] = names;

  const name =
    names.find((known) => known === chosen) ?? names.find((known) => known === repository) ?? first;

  if (name === undefined) {
    return (
      <div className="max-w-4xl">
        <PageHead title="Memory" />
        <p>There is nothing here that you can read.</p>
      </div>
    );
  }

  return <MemoryOf key={name} name={name} />;
}

type MemoryOfProps = { name: string };

function MemoryOf({ name }: MemoryOfProps) {
  const { memories, repositories } = useDashboard();
  const memory = memories[name] ?? NOTHING;
  const { text = "" } = usePageSearch();
  const canEdit = useCanEditMemory()(name);
  const [isEditing, setEditing] = useState(false);
  const words = text.toLowerCase();

  const sections = parseMemory(memory.text).map((section) => ({
    ...section,
    rules: section.rules.filter(({ lead, rest, pulls }) => {
      return `${lead} ${rest} ${pulls.join(" ")}`.toLowerCase().includes(words);
    }),
  }));

  return (
    <div className="max-w-4xl">
      <PageHead title="Memory">
        {!isEditing && (
          <>
            <MemoryChoice value={name} />
            {sections.length > 0 && <TextFilter label="Filter rules" />}
            {canEdit && (
              <Button variant="ghost" className="h-8.5" onClick={() => setEditing(true)}>
                <PencilSimpleIcon />
                {memory.text === "" ? "Write the first rule" : "Edit"}
              </Button>
            )}
          </>
        )}
      </PageHead>
      <p className="-mt-3 mb-5 text-pretty text-muted-foreground">{describeMemory(name)}</p>
      {isEditing && <MemoryEditor name={name} memory={memory} onClose={() => setEditing(false)} />}
      {!isEditing && sections.length > 0 && (
        <RuleTabs
          sections={sections}
          repository={repositories.find((repository) => repository === name)}
        />
      )}
      {canEdit && !isEditing && sections.length === 0 && memory.text !== "" && (
        <p className="text-base whitespace-pre-wrap">{memory.text}</p>
      )}
      {!canEdit && sections.length === 0 && <p>Nothing yet.</p>}
    </div>
  );
}

function describeMemory(name: string): string {
  if (name === ORGANIZATION) {
    return "Reviews in every repository follow these rules. Learned from merged pull requests.";
  }

  return name.startsWith(CONTRIBUTORS)
    ? `What to look for in the pull requests of ${name.slice(CONTRIBUTORS.length)}. Learned from merged ones.`
    : "Reviews of this repository follow these rules. Learned from merged pull requests.";
}
