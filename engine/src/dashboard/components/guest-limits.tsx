import { type FormEvent, useId, useState } from "react";
import { type GuestLimits, MOST_GUEST_REVIEWS } from "../../settings/guests.ts";
import { describeRate, RateInput } from "@/components/rate-input";
import { NumberInput, SaveResult } from "@/components/settings-form";
import { Button } from "@/components/ui/button";
import { saveGuestLimits } from "@/lib/api";
import { useSave } from "@/lib/dashboard";
import { formatCount } from "@/lib/format";

type GuestLimitsFormProps = { saved: GuestLimits };

export function GuestLimitsForm({ saved }: GuestLimitsFormProps) {
  const id = useId();
  const [draft, setDraft] = useState<GuestLimits | null>(null);
  const { mutate, isPending, isSuccess, error, reset } = useSave(saveGuestLimits);

  if (draft === null) {
    return (
      <div className="mt-3 text-muted-foreground">
        <p>
          At most {formatCount(saved.perPull, "review")} of one PR, {describeRate(saved.perGuest)}{" "}
          for each guest, and {describeRate(saved.together)} for all of them.{" "}
          <button
            type="button"
            className="text-foreground underline underline-offset-3"
            onClick={() => {
              reset();
              setDraft(saved);
            }}
          >
            Change limits
          </button>
        </p>
        <SaveResult isSaved={isSuccess} error={null} />
      </div>
    );
  }

  const save = (event: FormEvent) => {
    event.preventDefault();
    mutate(draft, { onSuccess: () => setDraft(null) });
  };

  return (
    <form onSubmit={save} className="mt-4 grid grid-cols-[auto_1fr] items-center gap-x-6 gap-y-3">
      <label htmlFor={`${id}-pull`}>One PR</label>
      <div className="flex items-center gap-2.5">
        <NumberInput
          id={`${id}-pull`}
          value={draft.perPull}
          max={MOST_GUEST_REVIEWS}
          isLocked={isPending}
          onChange={(perPull) => setDraft({ ...draft, perPull })}
        />
        <span className="px-2.5 text-muted-foreground">reviews</span>
      </div>
      <label htmlFor={`${id}-guest`}>Each guest</label>
      <div className="flex items-center gap-2.5">
        <RateInput
          id={`${id}-guest`}
          label="Each guest"
          value={draft.perGuest}
          isLocked={isPending}
          onChange={(perGuest) => setDraft({ ...draft, perGuest })}
        />
      </div>
      <label htmlFor={`${id}-together`}>All guests</label>
      <div className="flex items-center gap-2.5">
        <RateInput
          id={`${id}-together`}
          label="All guests"
          value={draft.together}
          isLocked={isPending}
          onChange={(together) => setDraft({ ...draft, together })}
        />
      </div>
      <div className="col-span-2 flex items-center gap-3">
        <Button type="submit" disabled={isPending}>
          {isPending ? "Saving…" : "Save limits"}
        </Button>
        <Button type="button" variant="ghost" disabled={isPending} onClick={() => setDraft(null)}>
          Discard
        </Button>
        <SaveResult isSaved={false} error={error} />
      </div>
    </form>
  );
}
