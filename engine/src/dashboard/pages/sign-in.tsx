import { GithubLogoIcon } from "@phosphor-icons/react";
import { AppPicture } from "@/components/app-picture";
import { Button } from "@/components/ui/button";
import { useApp } from "@/lib/dashboard";

export function SignInPage() {
  const { name } = useApp();
  const path = encodeURIComponent(location.pathname + location.search);

  return (
    <main className="grid min-h-dvh place-content-center justify-items-center gap-5 p-6">
      <AppPicture name="reading" className="size-24 rounded-2xl" />
      <h1 className="text-xl font-semibold tracking-tight">{name}</h1>
      <Button size="lg" nativeButton={false} render={<a href={`/sign-in?path=${path}`} />}>
        <GithubLogoIcon weight="fill" />
        Sign in with GitHub
      </Button>
    </main>
  );
}
