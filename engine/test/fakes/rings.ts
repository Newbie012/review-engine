const files = import.meta.glob<string>("../../src/dashboard/public/rings/*.svg", {
  query: "?raw",
  import: "default",
  eager: true,
});

export function readRing(name: string): string[] {
  return ["light", "dark"].map((theme) => {
    const file = files[`../../src/dashboard/public/rings/${name}-${theme}.svg`] ?? "";
    const words = file.replace(/<svg x=.*<\/svg>(?=<g)/, "");
    return [...words.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map(([, text]) => text).join(" · ");
  });
}
