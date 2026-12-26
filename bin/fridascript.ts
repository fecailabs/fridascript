import { Buffer } from "node:buffer";
import { ConfigError, loadConfigFile } from "../lib/config.ts";
import { checkFile, compile } from "../lib/compiler.ts";
import { toJson, writeArtifact } from "../lib/output.ts";
import { listTemplates, TemplateNotFoundError, UnsupportedPlatformError } from "../lib/registry.ts";

export const VERSION = "0.1.0";

export interface CliRun {
  code: number;
  stdout: string;
  stderr: string;
}

class UsageError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UsageError";
  }
}

const USAGE = `fridascript ${VERSION} - Frida hook script compiler for authorised mobile application testing

Usage:
  fridascript list
      Print every template in the registry with its supported platforms.
  fridascript build --template <name> --config <config.json> -o <output.js> [--json]
      Compile a template with a JSON config file and write the Frida script.
  fridascript check -f <script.js>
      Syntax-check an emitted Frida script with node --check.
  fridascript --help
      Show this help.

Exit codes:
  0  success
  1  runtime failure (syntax check failed or a file could not be read)
  2  usage or validation error
`;

function takeValue(argv: string[], flags: string[]): string {
  for (let i = 0; i < argv.length; i++) {
    const index = flags.indexOf(argv[i]);
    if (index !== -1) {
      const value = argv[i + 1];
      if (value === undefined || value === "") {
        throw new UsageError(`flag ${flags[index]} requires a value`);
      }
      return value;
    }
  }
  throw new UsageError(`missing required flag ${flags[0]}`);
}

function hasFlag(argv: string[], flag: string): boolean {
  return argv.includes(flag);
}

function listMode(out: string[]): number {
  for (const template of listTemplates()) {
    out.push(`${template.name}  [${template.platforms.join(", ")}]`);
    out.push(`    ${template.description}`);
  }
  return 0;
}

function buildMode(argv: string[], out: string[]): number {
  const templateName = takeValue(argv, ["--template", "-t"]);
  const configPath = takeValue(argv, ["--config", "-c"]);
  const outputPath = takeValue(argv, ["-o", "--output"]);
  const config = loadConfigFile(configPath);
  const built = compile(templateName, config);
  const bytes = Buffer.byteLength(built.script, "utf8");
  const written = writeArtifact(outputPath, built.script);
  if (hasFlag(argv, "--json")) {
    out.push(toJson({
      template: built.name,
      platform: config.platform,
      package: config.package,
      output: written,
      bytes
    }));
  } else {
    out.push(`wrote ${written} (${built.name}, ${bytes} bytes)`);
  }
  return 0;
}

function checkMode(argv: string[], out: string[], err: string[]): number {
  const path = takeValue(argv, ["-f", "--file"]);
  const result = checkFile(path);
  if (!result.ok) {
    err.push(`invalid: ${result.detail}`);
    return 1;
  }
  out.push(`ok: ${result.detail}`);
  return 0;
}

const USAGE_ERRORS: (new (...args: never[]) => Error)[] = [UsageError, ConfigError, TemplateNotFoundError, UnsupportedPlatformError];

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function runCli(argv: string[]): CliRun {
  const out: string[] = [];
  const err: string[] = [];
  const finish = (code: number): CliRun => ({
    code,
    stdout: out.length > 0 ? out.join("\n") + "\n" : "",
    stderr: err.length > 0 ? err.join("\n") + "\n" : ""
  });
  const [mode, ...rest] = argv;
  try {
    if (mode === undefined || mode === "-h" || mode === "--help" || mode === "help") {
      out.push(USAGE);
      return finish(0);
    }
    if (mode === "--version") {
      out.push(VERSION);
      return finish(0);
    }
    if (mode === "list") {
      return finish(listMode(out));
    }
    if (mode === "build") {
      return finish(buildMode(rest, out));
    }
    if (mode === "check") {
      return finish(checkMode(rest, out, err));
    }
    throw new UsageError(`unknown mode "${mode}", expected list, build or check`);
  } catch (error) {
    err.push(`error: ${messageOf(error)}`);
    return finish(USAGE_ERRORS.some((kind) => error instanceof kind) ? 2 : 1);
  }
}

const entry = process.argv[1] ?? "";
if (entry.endsWith("fridascript.ts")) {
  const run = runCli(process.argv.slice(2));
  if (run.stdout.length > 0) {
    process.stdout.write(run.stdout);
  }
  if (run.stderr.length > 0) {
    process.stderr.write(run.stderr);
  }
  process.exitCode = run.code;
}
