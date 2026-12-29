import { Avatar } from "@base-ui/react/avatar";
import { UserIcon } from "@phosphor-icons/react";

type PersonNameProps = { login: string; id: number | undefined; name: string | null | undefined };

export function PersonName({ login, id, name }: PersonNameProps) {
  return (
    <span className="flex min-w-0 items-center gap-3">
      <Avatar.Root className="grid size-7 shrink-0 place-items-center overflow-hidden rounded-full bg-muted text-muted-foreground">
        {id !== undefined && (
          <Avatar.Image
            src={`https://avatars.githubusercontent.com/u/${id}?s=64`}
            alt=""
            className="size-full"
          />
        )}
        <Avatar.Fallback>
          <UserIcon aria-hidden className="size-4" />
        </Avatar.Fallback>
      </Avatar.Root>
      <span className="grid min-w-0 text-left">
        <span className="truncate font-medium">{login}</span>
        {name != null && (
          <span className="truncate text-xs font-normal text-muted-foreground">{name}</span>
        )}
      </span>
    </span>
  );
}
