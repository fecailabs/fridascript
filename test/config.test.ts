import assert from "node:assert/strict";
import test from "node:test";
import { rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { CONFIG_PLACEHOLDER, ConfigError, loadConfigFile, serializeConfig, validateConfig } from "../lib/config.ts";
import { makeTestDir } from "./helpers.ts";

function assertConfigError(fn: () => unknown, pattern: RegExp): void {
  assert.throws(fn, (error: unknown) => error instanceof ConfigError && pattern.test(error.message));
}

test("validateConfig accepts a complete android config", () => {
  const config = validateConfig({
    platform: "android",
    package: "com.example.app",
    classes: ["com.example.app.MainActivity"],
    verbose: true
  });
  assert.deepEqual(config, {
    platform: "android",
    package: "com.example.app",
    classes: ["com.example.app.MainActivity"],
    verbose: true
  });
});

test("validateConfig defaults classes and verbose for an ios config", () => {
  const config = validateConfig({ platform: "ios", package: "com.example.bundle" });
  assert.deepEqual(config, {
    platform: "ios",
    package: "com.example.bundle",
    classes: [],
    verbose: false
  });
});

test("validateConfig rejects a missing platform", () => {
  assertConfigError(() => validateConfig({ package: "com.example.app" }), /missing required field "platform"/);
});

test("validateConfig rejects an unknown platform", () => {
  assertConfigError(() => validateConfig({ platform: "windows", package: "com.example.app" }), /"platform" must be "android" or "ios"/);
});

test("validateConfig rejects a missing or malformed package", () => {
  assertConfigError(() => validateConfig({ platform: "android" }), /missing required field "package"/);
  for (const bad of ["", "nodots", "com exam pl e", "1com.example", "com..example"]) {
    assertConfigError(() => validateConfig({ platform: "android", package: bad }), /"package" must be a dotted identifier/);
  }
});

test("validateConfig rejects malformed class patterns", () => {
  assertConfigError(
    () => validateConfig({ platform: "android", package: "com.example.app", classes: [42] }),
    /"classes\[0\]"/
  );
  assertConfigError(
    () => validateConfig({ platform: "android", package: "com.example.app", classes: "MainActivity" }),
    /"classes" must be an array/
  );
});

test("validateConfig accepts wildcard class patterns", () => {
  const config = validateConfig({
    platform: "android",
    package: "com.example.app",
    classes: ["com.example.app.MainActivity", "com.example.app.ui.*"]
  });
  assert.deepEqual(config.classes, ["com.example.app.MainActivity", "com.example.app.ui.*"]);
});

test("validateConfig rejects a verbose field that is not a boolean", () => {
  assertConfigError(() => validateConfig({ platform: "android", package: "com.example.app", verbose: "yes" }), /"verbose" must be a boolean/);
});

test("validateConfig rejects unknown fields", () => {
  assertConfigError(
    () => validateConfig({ platform: "android", package: "com.example.app", device: "pixel" }),
    /unknown config field "device"/
  );
});

test("loadConfigFile reads and validates a json file", () => {
  const dir = makeTestDir();
  try {
    const path = join(dir, "config.json");
    writeFileSync(path, JSON.stringify({ platform: "android", package: "com.example.app" }));
    const config = loadConfigFile(path);
    assert.equal(config.platform, "android");
    assert.equal(config.package, "com.example.app");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("loadConfigFile raises a clear error for invalid json", () => {
  const dir = makeTestDir();
  try {
    const path = join(dir, "broken.json");
    writeFileSync(path, "{not json");
    assertConfigError(() => loadConfigFile(path), /is not valid JSON/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("loadConfigFile raises a clear error for an unreadable file", () => {
  const dir = makeTestDir();
  try {
    assertConfigError(() => loadConfigFile(join(dir, "missing.json")), /cannot read config file/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("serializeConfig emits compact json carrying every field", () => {
  const config = validateConfig({ platform: "android", package: "com.example.app", verbose: true });
  const text = serializeConfig(config);
  const parsed = JSON.parse(text);
  assert.equal(parsed.platform, "android");
  assert.equal(parsed.package, "com.example.app");
  assert.deepEqual(parsed.classes, []);
  assert.equal(parsed.verbose, true);
  assert.equal(text.includes(CONFIG_PLACEHOLDER), false);
});
