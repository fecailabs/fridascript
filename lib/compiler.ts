import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { CONFIG_PLACEHOLDER, serializeConfig, validateConfig, type FridaConfig } from "./config.ts";
import { getTemplate, UnsupportedPlatformError } from "./registry.ts";

export interface BuiltScript {
  name: string;
  script: string;
}

export interface SyntaxCheck {
  ok: boolean;
  detail: string;
}

export class CompilerError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CompilerError";
  }
}

export class ScriptSyntaxError extends Error {
  readonly detail: string;

  constructor(detail: string) {
    super(`emitted script failed the syntax check: ${detail}`);
    this.name = "ScriptSyntaxError";
    this.detail = detail;
  }
}

export function compile(templateName: string, rawConfig: unknown): BuiltScript {
  const config = validateConfig(rawConfig);
  const template = getTemplate(templateName);
  if (!template.platforms.includes(config.platform)) {
    throw new UnsupportedPlatformError(template.name, config.platform, template.platforms);
  }
  const emitted = template.build(config);
  if (emitted.name !== template.name) {
    throw new CompilerError(`template "${template.name}" produced output named "${emitted.name}"`);
  }
  const script = injectConfig(emitted.script, config);
  const check = checkSyntax(script, template.name);
  if (!check.ok) {
    throw new ScriptSyntaxError(check.detail);
  }
  return { name: template.name, script };
}

export function injectConfig(script: string, config: FridaConfig): string {
  if (!script.includes(CONFIG_PLACEHOLDER)) {
    throw new CompilerError("template output is missing the config placeholder");
  }
  return script.split(CONFIG_PLACEHOLDER).join(serializeConfig(config));
}

export function checkSyntax(script: string, label: string): SyntaxCheck {
  const dir = mkdtempSync(join(tmpdir(), "fridascript-check-"));
  const file = join(dir, "emitted.js");
  try {
    writeFileSync(file, script);
    const result = spawnSync(process.execPath, ["--check", file], { encoding: "utf8" });
    if (result.error !== undefined) {
      return { ok: false, detail: `${label}: ${result.error.message}` };
    }
    if (result.status === 0) {
      return { ok: true, detail: `${label} passes node --check` };
    }
    const detail = (result.stderr ?? "").trim() || `node --check exited with status ${result.status}`;
    return { ok: false, detail: `${label}: ${detail}` };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

export function checkFile(path: string): SyntaxCheck {
  let script: string;
  try {
    script = readFileSync(path, "utf8");
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    return { ok: false, detail: `${path}: ${reason}` };
  }
  return checkSyntax(script, path);
}
