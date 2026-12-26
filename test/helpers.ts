import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { FridaConfig } from "../lib/config.ts";

export function makeTestDir(prefix = "fridascript-test-"): string {
  return mkdtempSync(join(tmpdir(), prefix));
}

export function androidConfig(overrides: Partial<FridaConfig> = {}): FridaConfig {
  return { platform: "android", package: "com.example.app", classes: [], verbose: false, ...overrides };
}

export function iosConfig(overrides: Partial<FridaConfig> = {}): FridaConfig {
  return { platform: "ios", package: "com.example.app", classes: [], verbose: false, ...overrides };
}
