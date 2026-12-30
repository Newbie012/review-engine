import { MOST_GUEST_REVIEWS, type Rate, type Unit, UNITS } from "../../settings/guests.ts";
import { Choice } from "@/components/choice";
import { NumberInput } from "@/components/settings-form";

type RateInputProps = {
  id: string;
  label: string;
  value: Rate;
  isLocked: boolean;
  onChange: (value: Rate) => void;
};

export function RateInput({ id, label, value, isLocked, onChange }: RateInputProps) {
  return (
    <>
      <NumberInput
        id={id}
        value={value.count}
        max={MOST_GUEST_REVIEWS}
        isLocked={isLocked}
        onChange={(count) => onChange({ ...value, count })}
      />
      <Choice<Unit>
        label={`Unit of: ${label}`}
        value={value.unit}
        options={UNITS.map((unit) => ({ value: unit, label: describeUnit(unit) }))}
        isLocked={isLocked}
        onChange={(unit) => onChange({ ...value, unit })}
      />
    </>
  );
}

export function describeRate({ count, unit }: Rate): string {
  return `${count} ${describeUnit(unit)}`;
}

function describeUnit(unit: Unit): string {
  return unit === "hour" ? "an hour" : `a ${unit}`;
}
