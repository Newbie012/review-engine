import type { AppInfo } from "./app-info.ts";

const FEATURES = ["guests"] as const;

type Feature = (typeof FEATURES)[number];

export function hasFeature({ features = [] }: AppInfo, feature: Feature): boolean {
  return features.includes(feature);
}

export function checkFeatures({ features = [] }: AppInfo) {
  const known: unknown[] = [...FEATURES];
  const isValid = Array.isArray(features) && features.every((name) => known.includes(name));

  if (!isValid) {
    throw new Error(
      `"features" in app.json is ${JSON.stringify(features)}. It's a list, and can have: ${FEATURES.join(", ")}.`,
    );
  }
}
