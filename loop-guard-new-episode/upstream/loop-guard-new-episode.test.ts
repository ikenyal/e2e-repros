/** New repetition episodes must receive their own notice, even when its wording is unchanged. */

import { beforeAll, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { loadAiSdk } from '@e2e-dev/core/lib/agent/ai-sdk';
import { createProjectTools } from '@e2e-dev/core/lib/agent/default-agent';
import { createToolLoopExecutor } from '@e2e-dev/core/lib/agent/tool-loop';
import { defineTool } from '@e2e-dev/core/lib/agent/tool';
import { fakeExecutorContext } from '../helpers/fake-executor-context.ts';
import { installFakeLoopModel, loopCalls, type LoopToolCall } from '../helpers/fake-loop-model.ts';

/** A successful action: neither the failure-streak guard nor a device is involved. */
const call = (toolName: string, target = 'a'): LoopToolCall => ({ toolName, input: { target } });

/** Drives the real executor and records notices in the requests its model receives. */
async function run(script: readonly LoopToolCall[]) {
  const { context } = fakeExecutorContext({ secrets: [] });
  const executed: LoopToolCall[] = [];
  const tools = Object.fromEntries(['poke', 'read', 'peek', 'other'].map((toolName) => [
    toolName,
    defineTool({
      description: 'Records a successful scripted action.',
      inputSchema: z.object({ target: z.string() }),
      execute: async (input) => {
        executed.push({ toolName, input });
        return 'ok';
      },
    }, { mutates: false }),
  ]));
  const executor = createToolLoopExecutor({
    name: 'repetition-repro',
    buildPrompt: () => 'Run the scripted actions, then conclude.',
    tools: (ctx) => createProjectTools(ctx, tools),
  });
  const model = installFakeLoopModel(({ turn }) => {
    const next = script[turn - 1];
    return next === undefined
      ? [{ toolName: 'complete_step', input: { status: 'passed', summary: 'script finished' } }]
      : [next];
  });
  const result = await executor.runStep({ ...context, model });
  // A newly injected notice adds a user message. Old notices remain in later requests.
  const warnedBefore = loopCalls.filter((request, index) =>
    index > 0 && request.userMessages > loopCalls[index - 1]!.userMessages &&
    request.lastPrompt.includes('[SYSTEM NOTICE] You appear to be going in circles:'),
  ).map((request) => request.turn);
  return { result, executed, warnedBefore };
}

describe('each repetition episode gets a loop notice', () => {
  beforeAll(() => loadAiSdk());

  it('warns again for the same tool repeated on a different target', async () => {
    const script = [call('poke'), call('poke'), call('poke'), call('peek'), call('poke', 'b'), call('poke', 'b'), call('poke', 'b')];
    const actual = await run(script);
    expect(actual.result.status).toBe('passed');
    expect(actual.executed).toEqual(script);
    expect(actual.warnedBefore).toEqual([4, 8]);
  });

  it('warns again for a short cycle repeated on a different target', async () => {
    const script = [call('poke'), call('read'), call('poke'), call('read'), call('peek'), call('poke', 'b'), call('read', 'b'), call('poke', 'b'), call('read', 'b')];
    const actual = await run(script);
    expect(actual.result.status).toBe('passed');
    expect(actual.executed).toEqual(script);
    expect(actual.warnedBefore).toEqual([5, 10]);
  });

  it('control: warns for both episodes when the tool name changes', async () => {
    const script = [call('poke'), call('poke'), call('poke'), call('peek'), call('other', 'b'), call('other', 'b'), call('other', 'b')];
    const actual = await run(script);
    expect(actual.result.status).toBe('passed');
    expect(actual.executed).toEqual(script);
    expect(actual.warnedBefore).toEqual([4, 8]);
  });

  it('control: does not warn for three calls with different inputs', async () => {
    const script = [call('poke', 'a'), call('poke', 'b'), call('poke', 'c')];
    const actual = await run(script);
    expect(actual.result.status).toBe('passed');
    expect(actual.executed).toEqual(script);
    expect(actual.warnedBefore).toEqual([]);
  });
});
