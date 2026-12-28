import { cn } from "cn";
import { useApp } from "@/lib/dashboard";

type AppPictureProps = { name: "5" | "reading"; className: string };

export function AppPicture({ name, className }: AppPictureProps) {
  const { logo, look, pictures } = useApp();

  if (logo !== undefined) {
    return <img src={logo} alt="" className={cn("object-contain", className)} />;
  }

  if (look !== "rings") {
    return <img src={`${pictures}/${name}.png`} alt="" className={className} />;
  }

  return (
    <picture>
      <source media="(prefers-color-scheme: dark)" srcSet="/rings/logo-dark.svg" />
      <img src="/rings/logo-light.svg" alt="" className={className} />
    </picture>
  );
}
