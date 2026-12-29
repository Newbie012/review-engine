import { useId } from "react";
import { SaveResult } from "@/components/settings-form";
import { Spinner } from "@/components/spinner";
import { Switch } from "@/components/ui/switch";
import { saveOptIn } from "@/lib/api";
import { useDashboard, useSave } from "@/lib/dashboard";

export function OptIn() {
  const id = useId();
  const { isOptedIn } = useDashboard();
  const { mutate, isPending, variables, error } = useSave(saveOptIn);

  return (
    <section className="mt-12">
      <h2>Your pull requests</h2>
      <div className="flex items-center justify-between gap-6 py-4">
        <div>
          <label htmlFor={id} className="font-medium">
            Review my PRs automatically
          </label>
          <p className="max-w-lg text-muted-foreground">
            As soon as you open one, unless it's a draft. It works in repositories where you're a
            developer or more.
          </p>
        </div>
        <div className="flex items-center gap-3">
          {isPending && <Spinner label="Saving…" />}
          <Switch
            id={id}
            checked={isPending ? variables : isOptedIn}
            disabled={isPending}
            onCheckedChange={(on) => mutate(on)}
          />
        </div>
      </div>
      <SaveResult isSaved={false} error={error} />
    </section>
  );
}
