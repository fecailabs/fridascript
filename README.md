# fridascript

Frida hook script compiler with a template registry for authorised mobile application security testing (TypeScript).

fridascript turns a small JSON config into a clean, syntax-checked Frida hook script by combining a template from its registry with your target's package name and class patterns. It runs entirely locally: no Frida server, device or network connection is required to compile scripts.

## Install

Requires Node 22+ (tested on Node 26). No dependencies are installed; the tool runs straight from the checkout via `npx tsx`:

```bash
git clone https://github.com/fecailabs/fridascript && cd fridascript
npx -y tsx bin/fridascript.ts -h
```

## Features

- Template registry with five hook templates, each emitting clean JavaScript with no comments and no leftover placeholders.
- `pinning-bypass` supports android and ios; `root-detect`, `crypto-capture`, `method-trace` and `prefs-dump` are android-only and are refused for other platforms with a clear error.
- Strict JSON config validation with named-field error messages (missing platform, unknown fields, malformed package or class patterns).
- Every emitted script is validated with `node --check` before it is written, and the standalone `check` mode re-validates any script file.
- Deterministic builds: the same config and template always produce byte-identical output.
- `build --json` prints a machine-readable summary with template, platform, package, output path and byte count.

Each feature above is covered by a test in `test/` (`npx -y tsx --test test/*.test.ts`).

## Usage

List the registry:

```bash
npx -y tsx bin/fridascript.ts list
```

Compile a template against a config file:

```bash
npx -y tsx bin/fridascript.ts build --template pinning-bypass --config cfg.json -o out.js
wrote /tmp/out.js (pinning-bypass, 4035 bytes)
```

Machine-readable build summary:

```bash
npx -y tsx bin/fridascript.ts build --template pinning-bypass --config cfg.json -o out.js --json
{
  "template": "pinning-bypass",
  "platform": "android",
  "package": "com.example.app",
  "output": "/tmp/out.js",
  "bytes": 4035
}
```

Syntax-check any emitted script (exit code 1 on failure):

```bash
npx -y tsx bin/fridascript.ts check -f out.js
ok: /tmp/out.js passes node --check
```

### Modes and options

| Mode | Flag | Description |
| --- | --- | --- |
| `list` | | Print every template with its supported platforms and description. |
| `build` | `--template, -t <name>` | Registry template to compile (required). |
| `build` | `--config, -c <file>` | JSON config file (required). |
| `build` | `-o, --output <file>` | Output path for the Frida script (required; parent directories are created). |
| `build` | `--json` | Print a JSON summary instead of the one-line path message. |
| `check` | `-f, --file <script>` | Script file to syntax-check with `node --check` (required). |
| any | `-h, --help, --version` | Show usage or version. |

Exit codes: `0` success, `1` runtime failure (syntax check failed, file unreadable), `2` usage or validation error (unknown template, unsupported platform, invalid config, bad flags).

## Config

```json
{
  "platform": "android",
  "package": "com.example.app",
  "classes": ["com.example.app.MainActivity", "com.example.app.ui.*"],
  "verbose": false
}
```

| Field | Type | Required | Meaning |
| --- | --- | --- | --- |
| `platform` | `"android"` or `"ios"` | yes | Target platform; templates are refused outside their supported platforms. |
| `package` | string | yes | Application id / bundle id, e.g. `com.example.app`. Must be a dotted identifier. |
| `classes` | string[] | no | Exact class names or prefix patterns ending with `*` (used by `method-trace`, embedded in every script's `CONFIG`). |
| `verbose` | boolean | no | Verbose runtime logging in the emitted script; also keeps full hex payloads untruncated in `crypto-capture`. Defaults to `false`. |

Unknown fields, a missing platform, a malformed package or a malformed class pattern are rejected with exit code 2 and a message naming the offending field.

## Templates

| Template | Platforms | What it hooks |
| --- | --- | --- |
| `pinning-bypass` | android, ios | okhttp3 `CertificatePinner.check`, conscrypt `TrustManagerImpl.checkServerTrusted` (each class in its own try/catch), permissive `SSLContext` TrustManager and HostnameVerifier; on ios `SecTrustEvaluate` and `SecTrustEvaluateWithError` are stubbed to success. |
| `root-detect` | android | `Runtime.exec` su lookups (denied with `IOException`), `File.exists` for common su binaries, `Build.TAGS` `test-keys` forced to `release-keys`, root manager packages hidden from `getPackageInfo`. |
| `crypto-capture` | android | `javax.crypto.Cipher.doFinal` and `javax.crypto.Mac.doFinal` (buffered and `byte[]` overloads) logging algorithm, input and output hex; `SecretKeySpec` construction logs key algorithm and length. |
| `method-trace` | android | Classes matching the configured `classes` patterns found via `Java.enumerateLoadedClasses`; logs entered/exited with an args summary per overload. |
| `prefs-dump` | android | Reads the app's `shared_prefs` xml files through `java.io` streams and prints their contents. |

## Sample emitted script

`build --template pinning-bypass --config cfg.json -o out.js` produces:

```javascript
'use strict';
const CONFIG = {"platform":"android","package":"com.example.app","classes":["com.example.app.MainActivity","com.example.app.ui.*"],"verbose":false};
function log(message) {
  console.log('[fridascript][pinning-bypass] ' + message);
}

function logVerbose(message) {
  if (CONFIG.verbose) {
    log(message);
  }
}

function useClass(className, hook) {
  Java.perform(function () {
    try {
      hook(Java.use(className));
      log('hooked ' + className);
    } catch (err) {
      logVerbose('class unavailable, skipped: ' + className + ' (' + err + ')');
    }
  });
}
```

The emitted script contains no comments and no unresolved placeholders, and always passes `node --check`.

## Development

```bash
npx -y esbuild bin/*.ts lib/*.ts lib/templates/*.ts --outdir=/tmp/fridascript-tc
npx -y tsx --test test/*.test.ts
```

Both commands must pass before every commit. Layout: `bin/fridascript.ts` (CLI), `lib/config.ts` (config validation), `lib/registry.ts` (template registry), `lib/templates/<template>.ts` (one file per template), `lib/compiler.ts` (placeholder injection plus syntax gate), `lib/output.ts` (artifact writer), `test/<name>.test.ts` (node:test suites).

## Scope

fridascript is for authorised mobile application security testing and research. Only run the emitted scripts against applications and devices you own or are explicitly permitted to assess.

## License

MIT, see [LICENSE](LICENSE).
