# agent: a new repeat or cycle with different inputs skips its loop warning

### What happened

The agent loop warns for the first repetition of a tool, but not for a later
repetition of the same tool on a different target in the same step. Short
cycles have the same problem.

The reproduction drives the real `e2e run` → `agent.act` → tool-loop path with
a local scripted model and successful project tools. No model API key,
browser, or device is needed. All four agent steps finish; two assertions fail
because the second warning never reaches the model.

| Script | Expected warning before model turns | Actual |
| --- | --- | --- |
| `poke(a)` ×3, `peek(a)`, `poke(b)` ×3 | 4, 8 | 4 |
| `[poke(a), read(a)]` ×2, `peek(a)`, `[poke(b), read(b)]` ×2 | 5, 10 | 5 |
| Control: second repetition uses `other(b)` instead | 4, 8 | 4, 8 |
| Control: `poke(a)`, `poke(b)`, `poke(c)` | none | none |

Expected: a distinct repetition episode receives its own warning when it
reaches the existing warning threshold, even if the warning wording matches
an earlier episode. Existing stop thresholds should remain unchanged.

### Reproduction

https://github.com/ikenyal/e2e-repros/tree/2988ca748e0cb03bce7d8874d379077abbc2f73e/loop-guard-new-episode

### Steps to reproduce

From a fresh checkout:

```sh
git clone https://github.com/ikenyal/e2e-repros.git
cd e2e-repros
git checkout 2988ca748e0cb03bce7d8874d379077abbc2f73e
cd loop-guard-new-episode
npm ci --ignore-scripts
npm test
```

Expected: 4 passing tests. Actual: 2 failed, 2 passed; exit code 1:

```text
repeat: expected [4] to equal [4,8]
cycle:  expected [5] to equal [5,10]
```

`evidence/*.json` contains the warning turns recorded from actual model
requests. The README also includes a regression test patch and commands for
upstream main, which reproduce the same missing notices against built core.

### Versions

- Published: `e2e@0.26.1`, `@e2e-dev/core@0.26.1`, `ai@7.1.4`, `zod@4.6.7`.
- Also reproduced on main `2d9c8312ae8168844088046e028f6d030520afa9`,
  with the core and runner built from source.
- Node `v22.23.5`, macOS arm64.
- Model: local scripted V4 model (`local-repro/scripted-loop`); no provider.

### Engine

not engine specific

### Anything else

`checkLoopGuards` compares the tool name and serialized input, but its repeat
and cycle reasons omit the input. In
[`LoopRun.prepareTurn`](https://github.com/e2e-inc/e2e/blob/2d9c8312ae8168844088046e028f6d030520afa9/packages/core/src/agent/tool-loop.ts#L825),
keyless warnings are deduplicated by `reason`, so the new episode has the same
reason and gets no new notice.

Related: #2724 and #2725 address consecutive **failed** actions. Every tool
here succeeds. #2725's description explicitly leaves keyless repeat/cycle
warning deduplication for a follow-up, and its current diff does not change
this path.

The upstream regression file has two failing cases and two passing controls;
the existing grammar/loop-guard files still pass all 56 tests. No production
fix is included. I would like to work on this follow-up if that scope fits.
