import { Autocomplete } from "@base-ui/react/autocomplete";
import { UserPlusIcon } from "@phosphor-icons/react";
import { useState } from "react";
import { PersonName } from "@/components/person-name";
import { Spinner } from "@/components/spinner";
import { Input } from "@/components/ui/input";
import { searchCandidates, type Suggestion, toLogin } from "@/lib/candidates";

type AddPersonProps = {
  label: string;
  placeholder: string;
  candidates: Suggestion[];
  isLocked: boolean;
  wait: "Loading…" | "Saving…" | null;
  onAdd: (login: string, options: { onSuccess: () => void }) => void;
};

export function AddPerson({
  label,
  placeholder,
  candidates,
  isLocked,
  wait,
  onAdd,
}: AddPersonProps) {
  const [text, setText] = useState("");
  const typed = toLogin(text);
  const found = searchCandidates(candidates, typed);
  const isKnown = found.some(({ login }) => login.toLowerCase() === typed.toLowerCase());
  const isFromOutside = typed !== "" && !isKnown;
  const logins = found.map(({ login }) => login);

  const addItem = (login: string) => {
    return {
      value: login,
      onClick: () => onAdd(login, { onSuccess: () => setText("") }),
      className:
        "flex min-h-10 cursor-pointer items-center gap-3 rounded-lg px-2.5 py-1.5 outline-none select-none data-highlighted:bg-foreground/8",
    };
  };

  return (
    <Autocomplete.Root
      items={isFromOutside ? [...logins, typed] : logins}
      filter={null}
      value={text}
      readOnly={isLocked}
      openOnInputClick
      onValueChange={(value, { reason }) => reason !== "item-press" && setText(value)}
    >
      <div className="relative mt-3">
        <Autocomplete.Input
          aria-label={label}
          placeholder={placeholder}
          render={<Input className="pr-9" />}
        />
        {wait !== null && (
          <span className="absolute inset-y-0 right-2.5 grid place-items-center">
            <Spinner label={wait} />
          </span>
        )}
      </div>
      <Autocomplete.Portal>
        <Autocomplete.Positioner align="start" sideOffset={6} className="z-50">
          <Autocomplete.Popup className="max-h-[min(20rem,var(--available-height))] w-(--anchor-width) overflow-y-auto overscroll-contain rounded-xl bg-popover p-1.5 shadow-float transition-opacity duration-150 ease-out data-empty:hidden data-ending-style:opacity-0 data-starting-style:opacity-0">
            <Autocomplete.List>
              {found.map((candidate) => {
                return (
                  <Autocomplete.Item key={candidate.login} {...addItem(candidate.login)}>
                    <PersonName
                      login={candidate.login}
                      id={candidate.id}
                      name={candidate.note ?? candidate.name}
                    />
                  </Autocomplete.Item>
                );
              })}
              {isFromOutside && (
                <Autocomplete.Item {...addItem(typed)}>
                  <UserPlusIcon aria-hidden className="mx-1.5 size-4 shrink-0" />
                  <span className="truncate">
                    Add <span className="font-medium">{typed}</span> from GitHub
                  </span>
                </Autocomplete.Item>
              )}
            </Autocomplete.List>
          </Autocomplete.Popup>
        </Autocomplete.Positioner>
      </Autocomplete.Portal>
    </Autocomplete.Root>
  );
}
