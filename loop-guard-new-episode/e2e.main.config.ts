import { defineEngine } from 'e2e/engine';
import { createProjectTools, createToolLoopExecutor, defineTool } from 'e2e/agent';
import { z } from 'zod';
import { model } from './model.ts';

// This executor only calls project tools, so it needs no browser or device.
const engine = defineEngine({
  name: 'local', version: '1.0.0', platform: 'test',
  start: async () => ({
    open: async () => ({ dispose: async () => undefined }),
    dispose: async () => undefined,
  }),
});

const tools = Object.fromEntries(['poke', 'read', 'peek', 'other'].map((name) => [name, defineTool({
  description: 'Returns a successful result for the scripted target.',
  inputSchema: z.object({ target: z.string() }),
  execute: async () => 'ok',
}, { mutates: false })]));

export default {
  tests: './tests/*.e2e.ts',
  workers: 1,
  cache: 'off',
  targets: [{ name: 'local', engine }],
  agents: {
    default: {
      model,
      executor: createToolLoopExecutor({
        name: 'repetition-repro',
        buildPrompt: (context) => context.step.instruction,
        tools: (context) => createProjectTools(context, tools),
      }),
    },
  },
};
