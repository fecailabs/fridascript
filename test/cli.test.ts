import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { runCli } from "../bin/fridascript.ts";
import { listTemplates } from "../lib/registry.ts";
import { makeTestDir } from "./helpers.ts";

interface Sandbox {
  dir: string;
  configPath: string;
  cleanup(): void;
}

function sandbox(config: Record<string, unknown>): Sandbox {
  const dir = makeTestDir();
  const configPath = join(dir, "cfg.json");
  writeFileSync(configPath, JSON.stringify(config));
  return { dir, configPath, cleanup: () => rmSync(dir, { recursive: true, force: true }) };
}

test("list mode prints every registry entry with platforms and description", () => {
  const run = runCli(["list"]);
  assert.equal(run.code, 0);
  for (const template of listTemplates()) {
    assert.ok(run.stdout.includes(template.name), `stdout must contain ${template.name}`);
    assert.ok(run.stdout.includes(template.platforms.join(", ")), `stdout must contain platforms of ${template.name}`);
    assert.ok(run.stdout.includes(template.description), `stdout must contain description of ${template.name}`);
  }
});

test("build compiles and writes the script and prints the output path", () => {
  const env = sandbox({ platform: "android", package: "com.example.app", verbose: true });
  try {
    const outPath = join(env.dir, "hooks.js");
    const run = runCli(["build", "--template", "crypto-capture", "--config", env.configPath, "-o", outPath]);
    assert.equal(run.code, 0);
    assert.ok(run.stdout.includes(outPath), "stdout must print the output path");
    const written = readFileSync(outPath, "utf8");
    assert.ok(written.includes("com.example.app"));
    assert.ok(written.includes("javax.crypto.Cipher"));
  } finally {
    env.cleanup();
  }
});

test("build --json emits a machine readable summary with real byte counts", () => {
  const env = sandbox({ platform: "ios", package: "com.example.bundle" });
  try {
    const outPath = join(env.dir, "pinning.js");
    const run = runCli(["build", "--template", "pinning-bypass", "--config", env.configPath, "-o", outPath, "--json"]);
    assert.equal(run.code, 0);
    const summary = JSON.parse(run.stdout);
    assert.equal(summary.template, "pinning-bypass");
    assert.equal(summary.platform, "ios");
    assert.equal(summary.package, "com.example.bundle");
    assert.equal(summary.output, outPath);
    assert.equal(summary.bytes, statSync(outPath).size);
  } finally {
    env.cleanup();
  }
});

test("build is byte deterministic across runs", () => {
  const env = sandbox({ platform: "android", package: "com.example.app", classes: ["com.example.app.ui.*"] });
  try {
    const first = join(env.dir, "first.js");
    const second = join(env.dir, "second.js");
    const args = ["build", "--template", "method-trace", "--config", env.configPath, "-o"];
    const runOne = runCli([...args, first]);
    const runTwo = runCli([...args, second]);
    assert.equal(runOne.code, 0);
    assert.equal(runTwo.code, 0);
    assert.ok(readFileSync(first).equals(readFileSync(second)), "same config must produce identical bytes");
  } finally {
    env.cleanup();
  }
});

test("build rejects an unknown template with exit code 2", () => {
  const env = sandbox({ platform: "android", package: "com.example.app" });
  try {
    const run = runCli(["build", "--template", "ssl-kill", "--config", env.configPath, "-o", join(env.dir, "x.js")]);
    assert.equal(run.code, 2);
    assert.ok(run.stderr.includes('unknown template "ssl-kill"'));
    assert.ok(run.stderr.includes("pinning-bypass"));
  } finally {
    env.cleanup();
  }
});

test("build rejects a config with a missing platform and names the field", () => {
  const env = sandbox({ package: "com.example.app" });
  try {
    const run = runCli(["build", "--template", "root-detect", "--config", env.configPath, "-o", join(env.dir, "x.js")]);
    assert.equal(run.code, 2);
    assert.ok(run.stderr.includes('"platform"'));
  } finally {
    env.cleanup();
  }
});

test("build rejects an unreadable config file with exit code 2", () => {
  const dir = makeTestDir();
  try {
    const run = runCli(["build", "--template", "root-detect", "--config", join(dir, "missing.json"), "-o", join(dir, "x.js")]);
    assert.equal(run.code, 2);
    assert.ok(run.stderr.includes("cannot read config file"));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("build rejects an unsupported platform combination with exit code 2", () => {
  const env = sandbox({ platform: "ios", package: "com.example.bundle" });
  try {
    const run = runCli(["build", "--template", "prefs-dump", "--config", env.configPath, "-o", join(env.dir, "x.js")]);
    assert.equal(run.code, 2);
    assert.ok(run.stderr.includes('does not support platform "ios"'));
  } finally {
    env.cleanup();
  }
});

test("check passes a freshly emitted script", () => {
  const env = sandbox({ platform: "android", package: "com.example.app" });
  try {
    const outPath = join(env.dir, "hooks.js");
    const build = runCli(["build", "--template", "prefs-dump", "--config", env.configPath, "-o", outPath]);
    assert.equal(build.code, 0);
    const run = runCli(["check", "-f", outPath]);
    assert.equal(run.code, 0);
    assert.ok(run.stdout.includes("ok:"));
    assert.ok(run.stdout.includes(outPath));
  } finally {
    env.cleanup();
  }
});

test("check fails on a broken script with a non-zero exit code", () => {
  const dir = makeTestDir();
  try {
    const outPath = join(dir, "broken.js");
    writeFileSync(outPath, "function broken( {\n");
    const run = runCli(["check", "-f", outPath]);
    assert.equal(run.code, 1);
    assert.ok(run.stderr.length > 0);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("check reports a missing file as a runtime failure", () => {
  const dir = makeTestDir();
  try {
    const run = runCli(["check", "-f", join(dir, "ghost.js")]);
    assert.equal(run.code, 1);
    assert.ok(run.stderr.includes("ghost.js"));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("help and usage errors behave as documented", () => {
  assert.equal(runCli([]).code, 0);
  assert.ok(runCli(["--help"]).stdout.includes("Usage:"));
  assert.ok(runCli(["--version"]).stdout.includes("0.1.0"));
  assert.equal(runCli(["frobnicate"]).code, 2);
  assert.equal(runCli(["build", "--template"]).code, 2);
  const missingOutput = runCli(["build", "--template", "root-detect", "--config", "whatever.json"]);
  assert.equal(missingOutput.code, 2);
  assert.ok(missingOutput.stderr.includes("-o"));
});
