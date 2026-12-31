import { TrashIcon } from "@phosphor-icons/react";
import { cn } from "cn";
import type { GuestCandidate } from "../../server/dashboard-data.ts";
import { type Guest, type Guests, isOver } from "../../settings/guests.ts";
import { AddPerson } from "@/components/add-person";
import { GuestLimitsForm } from "@/components/guest-limits";
import { findDay, LastDayChoice, LimitChoice } from "@/components/guest-terms";
import { Hint } from "@/components/hint";
import { PersonName } from "@/components/person-name";
import { SaveResult } from "@/components/settings-form";
import { Spinner } from "@/components/spinner";
import { Button } from "@/components/ui/button";
import { addGuest, removeGuest, saveGuest } from "@/lib/api";
import type { Suggestion } from "@/lib/candidates";
import { useDashboard, useGuestCandidatesQuery, useSave } from "@/lib/dashboard";
import { formatCount } from "@/lib/format";

const FIRST_STAY = 90;

type GuestSettingsProps = { guests: Guests };

type Change = { save: () => Promise<unknown> } & (
  { part: "addition" } | { part: "removal" | "limit" | "last day"; guest: Guest }
);

export function GuestSettings({ guests }: GuestSettingsProps) {
  const { people, ...limits } = guests;
  const { data: candidates = [], isLoading } = useGuestCandidatesQuery();
  const suggestions = useSuggestions(people, candidates);
  const { mutate, isPending, variables, error } = useSave(({ save }: Change) => save());
  const change = isPending ? variables : undefined;

  return (
    <section className="mt-12">
      <h2>Guests</h2>
      <p className="text-pretty text-muted-foreground">
        Their PRs from forks get reviews by themselves. They don't get a role or this dashboard.
      </p>
      <AddPerson
        label="Add a guest"
        placeholder="Add a person by GitHub username"
        candidates={suggestions}
        isLocked={isPending}
        wait={change?.part === "addition" ? "Saving…" : isLoading ? "Loading…" : null}
        onAdd={(login, options) => {
          const save = () => addGuest({ login, lastDay: findDay(FIRST_STAY) });
          mutate({ part: "addition", save }, options);
        }}
      />
      <ul aria-label="Guests" className="mt-3 divide-y">
        {people.map((saved) => {
          const own = change?.part !== "addition" && change?.guest.id === saved.id ? change : null;
          const guest = own?.guest ?? saved;

          const saveTerms = (part: "limit" | "last day", terms: Partial<Guest>) => {
            const changed = { ...saved, ...terms };
            mutate({ part, guest: changed, save: () => saveGuest(changed) });
          };

          return (
            <li key={saved.id} className="flex flex-wrap items-center py-2.5 sm:flex-nowrap">
              <span
                className={cn(
                  "min-w-0 grow basis-[calc(100%-2rem)] sm:basis-0",
                  isOver(guest) && "opacity-55",
                )}
              >
                <PersonName login={guest.login} id={guest.id} name={null} />
              </span>
              <span className="order-2 ml-7.5 flex sm:order-none sm:ml-0 sm:grid sm:grid-cols-[7.5rem_11.5rem] sm:justify-items-start">
                <LimitChoice
                  guest={guest}
                  shared={limits.perGuest}
                  isLocked={isPending}
                  isSaving={own?.part === "limit"}
                  onChange={(terms) => saveTerms("limit", terms)}
                />
                <LastDayChoice
                  guest={guest}
                  isLocked={isPending}
                  isSaving={own?.part === "last day"}
                  onChange={(terms) => saveTerms("last day", terms)}
                />
              </span>
              <Hint text="Remove">
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Remove the guest ${guest.login}`}
                  disabled={isPending}
                  onClick={() => {
                    mutate({ part: "removal", guest: saved, save: () => removeGuest(saved) });
                  }}
                >
                  {own?.part === "removal" ? <Spinner label="Saving…" /> : <TrashIcon />}
                </Button>
              </Hint>
            </li>
          );
        })}
      </ul>
      <SaveResult isSaved={false} error={error} />
      <GuestLimitsForm saved={limits} />
    </section>
  );
}

function useSuggestions(guests: Guest[], candidates: GuestCandidate[]): Suggestion[] {
  const { openPulls, admins, settings } = useDashboard();
  const approved = [...guests, ...(settings.approved ?? [])].map(({ login }) => login);
  const known = [...approved, ...admins];
  const authors = openPulls.filter(({ isFork }) => isFork).map(({ author }) => author);

  return [...new Set([...authors, ...candidates.map(({ login }) => login)])]
    .filter((login) => !known.includes(login) && !login.endsWith("[bot]"))
    .map((login) => {
      const { id, commits = 0 } = candidates.find((person) => person.login === login) ?? {};
      const pulls = authors.filter((author) => author === login).length;
      const note = pulls > 0 ? formatCount(pulls, "open PR") : formatCount(commits, "commit");
      return { login, ...(id !== undefined && { id }), name: null, note };
    });
}
