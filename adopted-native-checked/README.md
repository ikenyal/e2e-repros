# Adopted native controls lose their checked state

A deterministic reproduction through the real `e2e run` CLI and web engine.
An HTML checkbox or radio created in an iframe and then appended to the parent
document keeps its original JavaScript prototype. e2e misses its native checked
state: `toBeChecked()` fails, while **`not.toBeChecked()` incorrectly passes**.

No model, API key, cache, fake engine, or mocked reader is used.

## Run

Requirements: a supported Node version (`^22.22.3 || >=24.8.0`), npm, and Chromium.
Verified on macOS arm64 with Node `v26.13.1`; other operating systems were not tested.

```sh
npm ci --ignore-scripts
npx --no-install playwright-core install chromium
npm test
```

Exit **1** is the expected reproduction result: three regression expectations
fail and four controls pass. The browser install is unnecessary when that
Playwright version's Chromium is already installed.

Then check that these are the intended failures:

```sh
npm run verify
```

This exits **0** after confirming the three failures, four passing controls,
no startup errors, and the negative matcher's false pass.
The script starts a loopback HTTP fixture, generates its execution project under
`.projects/`, and runs the installed CLI. That project is ignored by Git.

## What fails

The fixture creates an ordinary checkbox, an iframe-created checkbox, an
unchecked iframe-created checkbox, an imported copy, and an iframe-created radio.
All are in the parent document when assertions run.

| Scenario | Unfixed result |
| --- | --- |
| Independently read `.checked`, owner document, and prototype in the page | Pass |
| Ordinary checked checkbox | Pass |
| Checked checkbox cloned with `document.importNode` | Pass |
| Adopted unchecked checkbox, negative assertion | Pass |
| Adopted checked checkbox: a `checked: true` role query matches, then `toBeChecked()` | Fail |
| Adopted checked checkbox: the negative matcher must reject | Fail: the matcher itself falsely passes |
| Adopted checked native radio, `toBeChecked()` | Fail |

The false-pass test catches an expected assertion rejection and checks that it
happened. On the unfixed engine the inner negative matcher passes, so that outer
check fails. This makes the incorrect success visible as a failing regression test.

The affected condition is **cross-document adoption**. Ordinary controls and
controls cloned with `importNode` pass the controls. This is not a claim that all
checkbox tests are affected.

## Verified versions

- Published packages: `e2e@0.26.1`, `@e2e-dev/core@0.26.1`,
  `@e2e-dev/web@0.17.2`, `playwright-core@1.65.1`. `package-lock.json` pins the graph.
- Built upstream main: `2d9c8312ae8168844088046e028f6d030520afa9`.
- Both CLI baselines: **3 failed / 4 passed**, exit 1; verification script passes.
- Upstream integration regression: **3 failed / 4 passed**.
- Upstream runner typecheck and lint of the new integration file passed.
- Not run: the full test suite, benchmarks, Firefox, BiDi, or Electron.

The published SDK calls its browser fixture `browser`; current main calls it
`context`. `tests/repro.e2e.ts` and `upstream/repro.e2e.ts` differ only in that
fixture name. Their assertions and the HTML fixture are identical.

## Run against built upstream

Install dependencies, build the upstream packages, and install its Chromium first.
Then, from this reproduction directory:

```sh
E2E_UPSTREAM=/absolute/path/to/e2e npm test
E2E_UPSTREAM=/absolute/path/to/e2e npm run verify
```

The script links the generated execution project to that checkout's built runner
and web package. It does not edit upstream source.

To run the self-contained regression test in a clean upstream checkout at the
verified SHA:

```sh
git apply /absolute/path/to/this-repro/upstream/repro-test.patch
pnpm build
pnpm --filter e2e exec vitest run --project integration tests/integration/adopted-native-checked.test.ts
```

It runs a real HTTP page and Chromium through the built runner, with no state mocks.

## Cause and related work

On the verified main, `describe()` in
[`packages/dom/src/in-page/read-semantics.ts`](https://github.com/e2e-inc/e2e/blob/2d9c8312ae8168844088046e028f6d030520afa9/packages/dom/src/in-page/read-semantics.ts#L1806)
reads native `.checked` only under `el instanceof HTMLInputElement`.
An adopted input fails that test against the parent document's constructor.
With no `aria-checked` fallback, its semantic node has no checked state.
The negative matcher then treats it as not checked.

[#2242](https://github.com/e2e-inc/e2e/pull/2242) already discusses adopted controls
while adding range-widget values, and explicitly preserves native input value
reads. It does not fix this checkbox/radio checked-state false pass.
[#1872](https://github.com/e2e-inc/e2e/issues/1872) concerns ARIA letter case;
these native inputs have no ARIA checked state.
[#2042](https://github.com/e2e-inc/e2e/pull/2042) concerns mobile action confirmation.
The open role-query PR [#3004](https://github.com/e2e-inc/e2e/pull/3004) changes
landmark and disabled semantics, without fixing this native checked-state branch.

## Evidence and files

- `fixture.html`, `e2e.config.ts`, `tests/repro.e2e.ts`: the page and public-package test.
- `run.mjs`, `verify.mjs`: CLI orchestration and reproduction verification.
- `verification/published/` and `verification/upstream/`: separate CLI summaries,
  reports, and checks. Local checkout paths are replaced with placeholders.
- `verification/upstream-integration.log`: upstream regression result.
- `upstream/repro-test.patch`: the regression test to apply upstream.

This bundle contains a reproduction and regression expectations; it does not
change production code.
