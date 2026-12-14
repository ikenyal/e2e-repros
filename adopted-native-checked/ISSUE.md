# web: not.toBeChecked passes on a checked native control adopted from another document

### What happened

A native checkbox or radio created in an iframe and then appended to the parent document loses its checked state in e2e's locator reads. This can make a negative assertion pass when the control is actually checked.

The fixture uses ordinary DOM adoption, with no ARIA checked state:

```js
const frame = document.createElement('iframe');
document.body.append(frame);
const input = frame.contentDocument.createElement('input');
input.type = 'checkbox';
input.checked = true;
input.setAttribute('aria-label', 'Accept terms');
document.body.append(input);
```

The page independently confirms `input.checked === true` and `input.ownerDocument === document`. A `getByRole('checkbox', { name: 'Accept terms', checked: true })` query matches it.

In separate tests:

```ts
await expect(checkbox).toBeChecked();     // fails: observed default states
await expect(checkbox).not.toBeChecked(); // incorrectly passes
```

Expected: `toBeChecked()` passes and `not.toBeChecked()` fails. A native radio adopted the same way also fails `toBeChecked()`.

This is limited to controls adopted across documents. An ordinary checked checkbox and a copy made with `document.importNode` both behave correctly.

### Reproduction

https://github.com/ikenyal/e2e-repros/tree/c5d66852a287089663648ef36849e548a795f782/adopted-native-checked

This link pins the reproduction commit. It includes the HTML fixture, config, seven tests, lockfile, separate published/main CLI evidence, and a self-contained upstream integration-test patch.

No model, API key, cache, fake engine, or mocked reader is involved.

### Steps to reproduce

```sh
git clone https://github.com/ikenyal/e2e-repros.git
cd e2e-repros
git checkout c5d66852a287089663648ef36849e548a795f782
cd adopted-native-checked
npm ci --ignore-scripts
npx --no-install playwright-core install chromium
npm test
npm run verify
```

`npm test` exits **1**: three regression expectations fail and four controls pass. For the false-pass case, the inner `not.toBeChecked()` succeeds incorrectly; an outer expectation exposes that as a failing test.

`npm run verify` exits **0**, confirming the intended failures, passing controls, and the negative matcher's incorrect success. It also checks that there were no startup/run-level errors.

### Versions

- Published: `e2e@0.26.1`, `@e2e-dev/core@0.26.1`, `@e2e-dev/web@0.17.2`, `playwright-core@1.65.1`.
- Also reproduced with built upstream main `2d9c8312ae8168844088046e028f6d030520afa9`.
- Node `v26.13.1`, macOS arm64, Chromium.
- Both CLI baselines and the upstream integration test: **3 failed / 4 passed**. Other browsers and engines were not tested.

### Engine

@e2e-dev/web

### Anything else

The checked-state branch in [main's shared DOM reader](https://github.com/e2e-inc/e2e/blob/2d9c8312ae8168844088046e028f6d030520afa9/packages/dom/src/in-page/read-semantics.ts#L1806) uses `el instanceof HTMLInputElement`. An adopted input keeps its original iframe's prototype, so it fails that check against the parent document's constructor. With no `aria-checked`, its node has no checked state, which the negative matcher treats as unchecked.

Related work: #2242 discusses adopted controls while adding range-widget values, but preserves existing native input value reads and does not fix this checkbox/radio state issue. #1872 concerns ARIA letter case; these inputs have no ARIA checked state. #2042 concerns mobile action confirmation.

The reproduction includes [an upstream regression patch](https://github.com/ikenyal/e2e-repros/blob/c5d66852a287089663648ef36849e548a795f782/adopted-native-checked/upstream/repro-test.patch). It uses the built runner and real Chromium; runner typecheck and lint of the new integration file passed. No production fix is included.
