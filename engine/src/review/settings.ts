import { readFileSync } from "node:fs";
import { SETTINGS } from "../settings/paths.ts";
import { findSettings, type SettingsFile } from "../settings/settings.ts";
import { readRequiredEnv } from "./actions.ts";

export const settingsFile: SettingsFile = JSON.parse(readFileSync(SETTINGS, "utf8"));
export const settings = findSettings(settingsFile, readRequiredEnv("REPOSITORY"));
