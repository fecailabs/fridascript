# Contributing

Open an issue to discuss significant changes before sending a pull request.

## Checks

```bash
npx -y esbuild bin/*.ts lib/*.ts lib/templates/*.ts --outdir=/tmp/fridascript-tc
npx -y tsx --test test/*.test.ts
```

Both commands must pass before every commit.

## Scope

fridascript is for authorised security testing and research.
