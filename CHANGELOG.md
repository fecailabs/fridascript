# Changelog

## 0.1.0

Initial release.

- Template registry with five hook templates: pinning-bypass (android, ios), root-detect, crypto-capture, method-trace and prefs-dump (android).
- Strict JSON config validation for platform, package, classes and verbose with named-field errors.
- Compiler with config placeholder injection and a node --check syntax gate on every emitted script.
- CLI modes: list, build (--json supported) and check; deterministic byte-identical builds.
