# e2e: a later repetition episode receives no loop warning

Deterministic reproduction through the real `e2e run` CLI and `agent.act`.
The local scripted model returns tool calls; the real executor dispatches the
successful project tools, checks loop guards, injects notices, and concludes.
No guard, executor, or AI SDK loop is mocked. No API key, network model call,
browser, or device is needed.

## Run the published-version reproduction

Requirements: a Node version supported by e2e (`^22.22.3 || >=24.8.0`), npm,
and a POSIX shell for the environment variables in `npm test`.

```sh
npm ci --ignore-scripts
npm test
```

The failing exit code **1** is the expected reproduction result:

| Scenario | Expected warning before model turns | Actual |
| --- | --- | --- |
| `repeat`: poke A three times, peek, poke B three times | 4, 8 | 4 |
| `cycle`: poke/read A twice, peek, poke/read B twice | 5, 10 | 5 |
| `differentTools` control: second repetition uses another tool name | 4, 8 | 4, 8 |
| `differentInputs` control: three different inputs, no exact repetition | none | none |

All four `agent.act` calls complete successfully. Two deterministic assertions
then fail because the second notice never reached the model. All project tools
return `ok`, so the failure-streak guard from #2724 / #2725 is not involved.

`evidence/*.json` records the warning turns observed in actual model requests.
These files are written when the scripted model concludes each step, before
the test reads them. `.e2e-repro/` contains the runner report and failure traces.
The token counts displayed by the CLI are fixed fake usage values from the
scripted model, not paid API usage.

## Verified baselines

- npm: `e2e@0.26.1`, `@e2e-dev/core@0.26.1`, `ai@7.1.4`, `zod@4.6.7`.
  `package-lock.json` pins the installed dependency graph.
- Upstream `main`: `2d9c8312ae8168844088046e028f6d030520afa9`, with core
  and runner built from source. The same CLI scenarios fail in the same way.
- Environment: Node `v22.23.5`, macOS arm64; checked on 2026-12-14 (JST).
- New upstream regression file: 2 failures, 2 passing controls.
- Existing `agent-grammar-tools.test.ts` and `loop-guards.test.ts`: 56 passed.
- Upstream `pnpm build` (24 packages), `pnpm --filter e2e run typecheck`,
  and lint of the new test/reproduction files passed.
- No full test-suite or benchmark claim is made. This bundle adds a
  reproduction; it does not change production behavior.

Captured output is in `verification/`. Local checkout paths in the logs are
replaced with `<upstream>` / `<repro>` for sharing.

## Run the upstream regression test

From a checkout of `e2e-inc/e2e` at the SHA above, apply the included test patch:

```sh
git apply /absolute/path/to/this-repro/upstream/repro-test.patch
pnpm install --frozen-lockfile
pnpm build
pnpm --filter e2e exec vitest run --project unit tests/unit/loop-guard-new-episode.test.ts
```

The test imports the **built core package** and drives `createToolLoopExecutor`
with the repository's existing fake-model helper. It also asserts that every
scripted action executed and the executor returned `passed`, before checking
the warning turns.

For the CLI against upstream main, copy `model.ts`, `tests/`, and
`e2e.main.config.ts` into `packages/e2e/repro-loop-guard/` in that checkout,
then run from that directory:

```sh
E2E_TELEMETRY_DISABLED=1 E2E_UPDATE_CHECK_DISABLED=1 node ../dist/cli/bin.js run --config e2e.main.config.ts --reporter list --output .e2e-repro
```

The published version and main have different engine contracts. The only
purpose of the two config files is to declare a minimal engine using the
contract each baseline accepts. The model and test scenarios are identical.

## Scope and related work

`checkLoopGuards` identifies calls by tool name **and input**, but its repeat
and cycle warning reasons include tool names and repetition counts without
the input. `LoopRun.prepareTurn` deduplicates keyless notices by that reason.
Two distinct episodes therefore produce the same reason and the second is
suppressed. A different tool name changes the reason and passes the control.

PR https://github.com/e2e-inc/e2e/pull/2725 explicitly leaves these keyless
repeat/cycle warnings for a follow-up. This reproduction does not propose a
fix or change thresholds, forced-stop behavior, or failure-streak behavior.

## Issue draft

The issue draft is kept in `ISSUE.md` beside this README. Its reproduction link
pins the original reproduction commit so later edits cannot change the evidence.
