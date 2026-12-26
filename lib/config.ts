import { readFileSync } from "node:fs";

export type Platform = "android" | "ios";

export const PLATFORMS: readonly Platform[] = ["android", "ios"];

export const CONFIG_PLACEHOLDER = "__FRIDASCRIPT_CONFIG__";

const CONFIG_FIELDS: readonly string[] = ["platform", "package", "classes", "verbose"];

const PACKAGE_PATTERN = /^[A-Za-z][A-Za-z0-9_]*(\.[A-Za-z][A-Za-z0-9_]*)+$/;

const CLASS_PATTERN = /^[A-Za-z_$][A-Za-z0-9_$]*(\.[A-Za-z0-9_$]+)*(\.\*)?$/;

export interface FridaConfig {
  platform: Platform;
  package: string;
  classes: string[];
  verbose: boolean;
}

export class ConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ConfigError";
  }
}

export function validateConfig(raw: unknown): FridaConfig {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    throw new ConfigError("invalid config: expected a JSON object with fields " + CONFIG_FIELDS.join(", "));
  }
  const record = raw as Record<string, unknown>;
  const issues: string[] = [];
  const platform = readPlatform(record, issues);
  const packageName = readPackage(record, issues);
  const classes = readClasses(record, issues);
  const verbose = readVerbose(record, issues);
  for (const key of Object.keys(record)) {
    if (!CONFIG_FIELDS.includes(key)) {
      issues.push(`unknown config field "${key}" (allowed: ${CONFIG_FIELDS.join(", ")})`);
    }
  }
  if (issues.length > 0) {
    throw new ConfigError("invalid config: " + issues.join("; "));
  }
  return { platform: platform as Platform, package: packageName, classes, verbose };
}

function readPlatform(record: Record<string, unknown>, issues: string[]): string {
  const value = record.platform;
  if (value === undefined) {
    issues.push('missing required field "platform" (expected "android" or "ios")');
    return "";
  }
  if (value !== "android" && value !== "ios") {
    issues.push(`field "platform" must be "android" or "ios", got ${JSON.stringify(value)}`);
    return "";
  }
  return value;
}

function readPackage(record: Record<string, unknown>, issues: string[]): string {
  const value = record.package;
  if (value === undefined) {
    issues.push('missing required field "package" (a dotted identifier like "com.example.app")');
    return "";
  }
  if (typeof value !== "string" || !PACKAGE_PATTERN.test(value)) {
    issues.push('field "package" must be a dotted identifier like "com.example.app"');
    return "";
  }
  return value;
}

function readClasses(record: Record<string, unknown>, issues: string[]): string[] {
  const value = record.classes;
  if (value === undefined) {
    return [];
  }
  if (!Array.isArray(value)) {
    issues.push('field "classes" must be an array of class name strings or patterns ending with "*"');
    return [];
  }
  const classes: string[] = [];
  for (let i = 0; i < value.length; i++) {
    const entry = value[i];
    if (typeof entry !== "string" || !CLASS_PATTERN.test(entry)) {
      issues.push(`field "classes[${i}]" must be a class name or a prefix pattern ending with "*", got ${JSON.stringify(entry)}`);
      continue;
    }
    classes.push(entry);
  }
  return classes;
}

function readVerbose(record: Record<string, unknown>, issues: string[]): boolean {
  const value = record.verbose;
  if (value === undefined) {
    return false;
  }
  if (typeof value !== "boolean") {
    issues.push(`field "verbose" must be a boolean, got ${JSON.stringify(value)}`);
    return false;
  }
  return value;
}

export function serializeConfig(config: FridaConfig): string {
  return JSON.stringify({
    platform: config.platform,
    package: config.package,
    classes: config.classes,
    verbose: config.verbose
  });
}

export function configHeader(): string {
  return "'use strict';\nconst CONFIG = " + CONFIG_PLACEHOLDER + ";\n";
}

export function loadConfigFile(path: string): FridaConfig {
  let text: string;
  try {
    text = readFileSync(path, "utf8");
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new ConfigError(`cannot read config file "${path}": ${reason}`);
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new ConfigError(`config file "${path}" is not valid JSON`);
  }
  return validateConfig(parsed);
}
