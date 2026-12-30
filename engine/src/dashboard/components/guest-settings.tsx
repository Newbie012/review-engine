import { TrashIcon } from "@phosphor-icons/react";
import { type FormEvent, useId, useState } from "react";
import { type GuestLimits, MOST_GUEST_REVIEWS } from "../../settings/guests.ts";
import type { Person } from "../../settings/settings.ts";
import { Hint } from "@/components/hint";
import { PersonName } from "@/components/person-name";
import { NumberInput, SaveResult } from "@/components/settings-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { addGuest, removeGuest, saveGuestLimits } from "@/lib/api";
import { toLogin } from "@/lib/candidates";
import { useSave } from "@/lib/dashboard";

const LIMITS: { name: keyof GuestLimits; title: string }[] = [
  { name: "perPull", title: "Reviews of one PR" },
  { name: "perHourEach", title: "Reviews in an hour, for one guest" },
  { name: "perHour", title: "Reviews in an hour, for all guests" },
];

type GuestSettingsProps = { guests: Partial<GuestLimits> & { people?: Person[] } };

export function GuestSettings({ guests }: GuestSettingsProps) {
  const { people = [], ...limits } = guests;

  return (
    <section className="mt-12">
      <h2>Guests</h2>
      <p className="text-pretty text-muted-foreground">
        People from outside whose PRs from forks get reviews by themselves. They can't do anything
        else here, and don't have to set anything up.
      </p>
      <GuestList people={people} />
      <LimitsForm saved={limits} />
    </section>
  );
}

type GuestListProps = { people: Person[] };

function GuestList({ people }: GuestListProps) {
  const [text, setText] = useState("");
  const { mutate, isPending, error } = useSave((save: () => Promise<unknown>) => save());

  const add = (event: FormEvent) => {
    event.preventDefault();
    mutate(() => addGuest(toLogin(text)), { onSuccess: () => setText("") });
  };

  return (
    <>
      <form onSubmit={add} className="mt-3 flex gap-3">
        <Input
          aria-label="Add a guest"
          placeholder="GitHub username"
          value={text}
          readOnly={isPending}
          onChange={({ target }) => setText(target.value)}
        />
        <Button type="submit" disabled={isPending || toLogin(text) === ""}>
          Add guest
        </Button>
      </form>
      <ul aria-label="Guests" className="mt-3 divide-y">
        {people.map((person) => (
          <li key={person.id} className="flex h-13 items-center justify-between">
            <PersonName login={person.login} id={person.id} name={null} />
            <Hint text="Remove">
              <Button
                variant="ghost"
                size="icon"
                aria-label={`Remove the guest ${person.login}`}
                disabled={isPending}
                onClick={() => mutate(() => removeGuest(person))}
              >
                <TrashIcon />
              </Button>
            </Hint>
          </li>
        ))}
      </ul>
      <SaveResult isSaved={false} error={error} />
    </>
  );
}

type LimitsFormProps = { saved: Partial<GuestLimits> };

function LimitsForm({ saved }: LimitsFormProps) {
  const id = useId();
  const [draft, setDraft] = useState<Partial<GuestLimits>>({});
  const { mutate, isPending, isSuccess, error } = useSave(saveGuestLimits);
  const { perPull = 1, perHourEach = 1, perHour = 1 } = { ...saved, ...draft };
  const limits = { perPull, perHourEach, perHour };
  const isChanged = LIMITS.some(({ name }) => limits[name] !== saved[name]);

  const save = (event: FormEvent) => {
    event.preventDefault();
    mutate(limits, { onSuccess: () => setDraft({}) });
  };

  return (
    <form onSubmit={save} className="mt-3 grid gap-3">
      {LIMITS.map(({ name, title }) => (
        <div key={name} className="flex items-center justify-between gap-6">
          <label htmlFor={`${id}-${name}`} className="font-medium">
            {title}
          </label>
          <NumberInput
            id={`${id}-${name}`}
            value={limits[name]}
            max={MOST_GUEST_REVIEWS}
            isLocked={isPending}
            onChange={(limit) => setDraft({ ...draft, [name]: limit })}
          />
        </div>
      ))}
      <div className="flex min-h-8 items-center gap-3">
        {isChanged && (
          <Button type="submit" disabled={isPending}>
            Save limits
          </Button>
        )}
        <SaveResult isSaved={isSuccess && !isChanged} error={error} />
      </div>
    </form>
  );
}
