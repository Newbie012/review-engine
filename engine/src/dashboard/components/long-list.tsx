import { type ReactNode, useState } from "react";
import { Button } from "@/components/ui/button";

const SHOWN = 25;

type LongListProps = { items: ReactNode[]; empty: string };

export function LongList({ items, empty }: LongListProps) {
  const [isLong, setLong] = useState(false);

  if (items.length === 0) {
    return <p className="py-5 text-muted-foreground">{empty}</p>;
  }

  return (
    <>
      <ul className="-mx-3">{isLong ? items : items.slice(0, SHOWN)}</ul>
      {items.length > SHOWN && !isLong && (
        <Button
          variant="ghost"
          className="mt-1 -ml-2.5 text-muted-foreground"
          onClick={() => setLong(true)}
        >
          Show all {items.length}
        </Button>
      )}
    </>
  );
}
