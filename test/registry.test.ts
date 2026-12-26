import assert from "node:assert/strict";
import test from "node:test";
import { getTemplate, listTemplates, TemplateNotFoundError } from "../lib/registry.ts";

test("registry exposes the five documented templates in a stable order", () => {
  assert.deepEqual(
    listTemplates().map((template) => template.name),
    ["pinning-bypass", "root-detect", "crypto-capture", "method-trace", "prefs-dump"]
  );
});

test("every template documents a description and at least one supported platform", () => {
  for (const template of listTemplates()) {
    assert.ok(template.description.length > 20, `description for ${template.name}`);
    assert.ok(template.platforms.length > 0, `platforms for ${template.name}`);
    for (const platform of template.platforms) {
      assert.ok(platform === "android" || platform === "ios", `platform value for ${template.name}`);
    }
  }
});

test("pinning-bypass declares both android and ios support", () => {
  assert.deepEqual(getTemplate("pinning-bypass").platforms, ["android", "ios"]);
});

test("root-detect, crypto-capture, method-trace and prefs-dump declare android only", () => {
  for (const name of ["root-detect", "crypto-capture", "method-trace", "prefs-dump"]) {
    assert.deepEqual(getTemplate(name).platforms, ["android"]);
  }
});

test("getTemplate rejects unknown templates and lists the available ones", () => {
  assert.throws(
    () => getTemplate("ssl-kill"),
    (error: unknown) => error instanceof TemplateNotFoundError && /unknown template "ssl-kill".*pinning-bypass/.test(error.message)
  );
});

test("listTemplates returns a fresh array on every call", () => {
  const first = listTemplates();
  first.pop();
  assert.equal(listTemplates().length, 5);
});
