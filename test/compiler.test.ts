import assert from "node:assert/strict";
import test from "node:test";
import { spawnSync } from "node:child_process";
import { rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { CONFIG_PLACEHOLDER, ConfigError } from "../lib/config.ts";
import { checkSyntax, compile, CompilerError, injectConfig, ScriptSyntaxError } from "../lib/compiler.ts";
import { TemplateNotFoundError, UnsupportedPlatformError } from "../lib/registry.ts";
import { androidConfig, iosConfig, makeTestDir } from "./helpers.ts";

const TRACE_CLASSES = ["com.example.app.MainActivity", "com.example.app.ui.*"];

const MATRIX = [
  { name: "pinning-bypass", platform: "android" },
  { name: "pinning-bypass", platform: "ios" },
  { name: "root-detect", platform: "android" },
  { name: "crypto-capture", platform: "android" },
  { name: "method-trace", platform: "android" },
  { name: "prefs-dump", platform: "android" }
];

function assertSyntaxValid(script: string, label: string): void {
  const dir = makeTestDir();
  try {
    const file = join(dir, "emitted.js");
    writeFileSync(file, script);
    const result = spawnSync(process.execPath, ["--check", file], { encoding: "utf8" });
    assert.equal(result.status, 0, `${label} should pass node --check: ${result.stderr}`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

for (const entry of MATRIX) {
  test(`compile ${entry.name} for ${entry.platform} embeds config values and emits clean valid javascript`, () => {
    const overrides = { classes: TRACE_CLASSES, verbose: true };
    const config = entry.platform === "android" ? androidConfig(overrides) : iosConfig(overrides);
    const built = compile(entry.name, config);
    assert.equal(built.name, entry.name);
    assert.ok(built.script.includes(config.package), "package name must appear in the emitted script");
    for (const className of TRACE_CLASSES) {
      assert.ok(built.script.includes(className), `class pattern ${className} must appear in the emitted script`);
    }
    assert.equal(built.script.includes(CONFIG_PLACEHOLDER), false, "config placeholder must be replaced");
    for (const line of built.script.split("\n")) {
      const trimmed = line.trim();
      assert.ok(!trimmed.startsWith("//"), "emitted scripts must not contain comment lines");
      assert.ok(!trimmed.startsWith("/*"), "emitted scripts must not contain block comments");
    }
    assertSyntaxValid(built.script, `${entry.name}/${entry.platform}`);
  });
}

test("compile rejects platform combinations a template does not support", () => {
  for (const name of ["root-detect", "crypto-capture", "method-trace", "prefs-dump"]) {
    assert.throws(
      () => compile(name, iosConfig()),
      (error: unknown) => error instanceof UnsupportedPlatformError && error.message.includes(`"${name}"`)
    );
  }
});

test("compile builds pinning-bypass for ios as well as android", () => {
  const ios = compile("pinning-bypass", iosConfig({ verbose: true }));
  assert.ok(ios.script.includes("SecTrustEvaluate"));
  const android = compile("pinning-bypass", androidConfig({ verbose: true }));
  assert.ok(android.script.includes("okhttp3.CertificatePinner"));
});

test("compile is deterministic for identical configs", () => {
  const config = androidConfig({ classes: TRACE_CLASSES });
  const first = compile("method-trace", config);
  const second = compile("method-trace", config);
  assert.equal(first.script, second.script);
  assert.ok(Buffer.from(first.script).equals(Buffer.from(second.script)));
});

test("compile rejects an unknown template", () => {
  assert.throws(() => compile("ssl-kill", androidConfig()), TemplateNotFoundError);
});

test("compile rejects an invalid config before touching templates", () => {
  assert.throws(() => compile("pinning-bypass", { package: "com.example.app" }), ConfigError);
  assert.throws(() => compile("pinning-bypass", "not an object"), ConfigError);
});

test("compile fails loudly when a template forgets the config placeholder", () => {
  const config = androidConfig();
  assert.throws(() => injectConfig("const CONFIG = 'already set';", config), CompilerError);
  const injected = injectConfig("const CONFIG = " + CONFIG_PLACEHOLDER + ";", config);
  assert.ok(injected.includes('"com.example.app"'));
  assert.equal(injected.includes(CONFIG_PLACEHOLDER), false);
});

test("checkSyntax reports broken javascript and valid javascript", () => {
  const bad = checkSyntax("function broken( {", "broken-sample");
  assert.equal(bad.ok, false);
  assert.ok(bad.detail.includes("broken-sample"));
  const good = checkSyntax("console.log('ok');", "good-sample");
  assert.equal(good.ok, true);
});

test("a failed syntax check raises ScriptSyntaxError with the node detail", () => {
  const injected = injectConfig("const CONFIG = " + CONFIG_PLACEHOLDER + ";\nfunction broken( {", androidConfig());
  const check = checkSyntax(injected, "forced-broken");
  assert.equal(check.ok, false);
  assert.throws(() => {
    throw new ScriptSyntaxError(check.detail);
  }, (error: unknown) => error instanceof ScriptSyntaxError && error.detail === check.detail);
});
