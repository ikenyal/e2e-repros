import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';

const mode = process.env.E2E_UPSTREAM === undefined ? 'published' : 'upstream';
const evidence = JSON.parse(readFileSync(new URL('./verification/' + mode + '/summary.json', import.meta.url), 'utf8'));
assert.equal(evidence.exit, 1, 'the unfixed baseline must fail the regression expectations');
assert.deepEqual(evidence.runErrors, [], 'failures must come from assertions, not startup or infrastructure');
assert.equal(evidence.results.length, 7);
for (const result of evidence.results) {
  assert.equal(result.status, result.title.startsWith('control:') ? 'passed' : 'failed', result.title);
  if (result.title.startsWith('bug:')) {
    assert.equal(result.errors.length, 1, result.title);
    assert.equal(result.errors[0].code, 'ASSERTION_FAILED', result.title);
  }
}
const negative = evidence.results.find(result => result.title.includes('negative assertion'));
assert.ok(negative.steps.some(step => step.api === 'expect.not.toBeChecked' && step.status === 'passed'), 'the negative matcher itself must falsely pass');
assert.ok(negative.errors[0].message.includes('expected false to be true'), 'the outer regression expectation must expose that false pass');
const role = evidence.results.find(result => result.title.includes('role query'));
assert.ok(role.steps.some(step => step.api === 'expect.toHaveCount' && step.status === 'passed'), 'the checked:true role query must match the element');
const checks = { controlsPassed: 4, bugsExposed: 3, falseGreenConfirmed: true, startupErrors: 0 };
writeFileSync(new URL('./verification/' + mode + '/checked.json', import.meta.url), JSON.stringify(checks, null, 2) + '\n');
console.log('Confirmed: 4 passing controls, 3 reproduced failures, including a negative checkbox assertion that falsely passes.');
