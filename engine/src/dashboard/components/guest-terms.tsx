import { useId, useState } from "react";
import {
  type Guest,
  type GuestTerms,
  isDay,
  isOver,
  type Rate,
  toDay,
} from "../../settings/guests.ts";
import { Choice } from "@/components/choice";
import { describeRate, RateInput } from "@/components/rate-input";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { formatDate } from "@/lib/format";

const CUSTOM = { value: "custom", label: "Custom…", isApart: true };

const STAYS = [
  { days: 30, label: "In 30 days" },
  { days: 90, label: "In 90 days" },
  { days: 365, label: "In a year" },
];

const RATES: Rate[] = [
  { count: 1, unit: "day" },
  { count: 3, unit: "day" },
  { count: 1, unit: "week" },
  { count: 5, unit: "week" },
];

type ChoiceProps = {
  guest: Guest;
  isLocked: boolean;
  isSaving: boolean;
  onChange: (terms: GuestTerms) => void;
};

export function LastDayChoice({ guest, isLocked, isSaving, onChange }: ChoiceProps) {
  const [isCustom, setIsCustom] = useState(false);
  const { login, lastDay } = guest;

  const stays = STAYS.map(({ days, label }) => {
    const value = findDay(days);
    return { value, label, note: formatDate(value) };
  });

  return (
    <>
      <Choice<string>
        label={`Last day of ${login}`}
        value={lastDay ?? ""}
        shown={describeLastDay(guest)}
        options={[...stays, { value: "", label: "No end" }, CUSTOM]}
        isLocked={isLocked}
        isSaving={isSaving}
        onChange={(value) => {
          return value === CUSTOM.value
            ? setIsCustom(true)
            : onChange({ lastDay: value || undefined });
        }}
      />
      {isCustom && (
        <LastDayDialog
          login={login}
          first={isOver(guest) || lastDay === undefined ? findDay(90) : lastDay}
          onClose={() => setIsCustom(false)}
          onSave={(lastDay) => onChange({ lastDay })}
        />
      )}
    </>
  );
}

type LimitChoiceProps = ChoiceProps & { shared: Rate };

export function LimitChoice({ guest, shared, isLocked, isSaving, onChange }: LimitChoiceProps) {
  const [isCustom, setIsCustom] = useState(false);
  const { login, limit } = guest;
  const rates = RATES.map((rate) => ({
    value: describeRate(rate),
    label: describeRate(rate),
    rate,
  }));

  return (
    <>
      <Choice<string>
        label={`Limit of ${login}`}
        value={limit === undefined ? "" : describeRate(limit)}
        shown={describeRate(limit ?? shared)}
        options={[{ value: "", label: "Default", note: describeRate(shared) }, ...rates, CUSTOM]}
        isLocked={isLocked}
        isSaving={isSaving}
        onChange={(value) => {
          return value === CUSTOM.value
            ? setIsCustom(true)
            : onChange({ limit: rates.find((option) => option.value === value)?.rate });
        }}
      />
      {isCustom && (
        <LimitDialog
          login={login}
          first={limit ?? shared}
          onClose={() => setIsCustom(false)}
          onSave={(limit) => onChange({ limit })}
        />
      )}
    </>
  );
}

type DialogProps<T> = {
  login: string;
  first: T;
  onClose: () => void;
  onSave: (value: T) => void;
};

function LastDayDialog({ login, first, onClose, onSave }: DialogProps<string>) {
  const [day, setDay] = useState(first);

  return (
    <Dialog
      title="Last day"
      text={`${login} gets reviews until the end of this day.`}
      onClose={onClose}
      onSave={() => {
        onSave(day);
        onClose();
      }}
    >
      <Input
        type="date"
        aria-label="Last day"
        min={toDay(new Date())}
        value={day}
        required
        onChange={({ target }) => setDay(target.value)}
      />
    </Dialog>
  );
}

function LimitDialog({ login, first, onClose, onSave }: DialogProps<Rate>) {
  const id = useId();
  const [rate, setRate] = useState(first);

  return (
    <Dialog
      title={`Limit for ${login}`}
      text="Everyone else keeps their own."
      onClose={onClose}
      onSave={() => {
        onSave(rate);
        onClose();
      }}
    >
      <label htmlFor={id}>Reviews</label>
      <RateInput id={id} label="Reviews" value={rate} isLocked={false} onChange={setRate} />
    </Dialog>
  );
}

export function findDay(daysFromNow: number): string {
  return toDay(new Date(Date.now() + daysFromNow * 24 * 60 * 60 * 1000));
}

function describeLastDay(guest: Guest): string {
  const { lastDay } = guest;

  if (lastDay === undefined) {
    return "No end";
  }

  if (!isDay(lastDay)) {
    return "Ended";
  }

  return `${isOver(guest) ? "Ended" : "Until"} ${formatDate(lastDay)}`;
}
