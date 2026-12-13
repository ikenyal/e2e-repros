import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from 'e2e';

for (const [scenario, expected] of [
  ['repeat', [4, 8]],
  ['cycle', [5, 10]],
  ['differentTools', [4, 8]],
  ['differentInputs', []],
] as const) {
  test(scenario, async ({ agent }) => {
    await agent.act(scenario);
    const evidence = JSON.parse(readFileSync(join(process.cwd(), 'evidence', `${scenario}.json`), 'utf8'));
    expect(evidence.warnedBefore).toEqual(expected);
  });
}
