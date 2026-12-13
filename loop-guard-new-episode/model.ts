import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const action = (toolName: string, target = 'a') => ({ toolName, input: { target } });
const scripts = {
  repeat: [action('poke'), action('poke'), action('poke'), action('peek'), action('poke', 'b'), action('poke', 'b'), action('poke', 'b')],
  cycle: [action('poke'), action('read'), action('poke'), action('read'), action('peek'), action('poke', 'b'), action('read', 'b'), action('poke', 'b'), action('read', 'b')],
  differentTools: [action('poke'), action('poke'), action('poke'), action('peek'), action('other', 'b'), action('other', 'b'), action('other', 'b')],
  differentInputs: [action('poke', 'a'), action('poke', 'b'), action('poke', 'c')],
};

interface Part { type: string; text?: string }
interface Message { role: string; content: string | Part[] }
const text = (message: Message) => typeof message.content === 'string'
  ? message.content
  : message.content.filter((part) => part.type === 'text').map((part) => part.text ?? '').join('\n');
const runs = new Map<string, { previousUsers: number; warnedBefore: number[] }>();

/** Records the actual model requests from the built agent loop; no guard is mocked. */
export const model = {
  specificationVersion: 'v4',
  provider: 'local-repro',
  modelId: 'scripted-loop',
  supportedUrls: {},
  async doGenerate(options: { prompt: Message[] }) {
    const users = options.prompt.filter((message) => message.role === 'user');
    const scenario = text(users[0]!) as keyof typeof scripts;
    const script = scripts[scenario];
    if (script === undefined) throw new Error(`Unknown scenario: ${scenario}`);
    const turn = 1 + options.prompt.filter((message) => message.role === 'assistant').length;
    if (turn === 1) runs.set(scenario, { previousUsers: 1, warnedBefore: [] });
    const evidence = runs.get(scenario)!;
    if (users.length > evidence.previousUsers && text(users.at(-1)!).includes('[SYSTEM NOTICE] You appear to be going in circles:')) {
      evidence.warnedBefore.push(turn);
    }
    evidence.previousUsers = users.length;
    const next = script[turn - 1];
    if (next === undefined) {
      const directory = join(process.cwd(), 'evidence');
      mkdirSync(directory, { recursive: true });
      writeFileSync(join(directory, `${scenario}.json`), JSON.stringify({ scenario, turns: turn, warnedBefore: evidence.warnedBefore }, null, 2) + '\n');
    }
    const response = next ?? { toolName: 'complete_step', input: { status: 'passed', summary: 'script finished' } };
    return {
      content: [{ type: 'tool-call', toolCallId: `call_${turn}`, toolName: response.toolName, input: JSON.stringify(response.input) }],
      finishReason: { unified: 'tool-calls', raw: 'tool-calls' },
      usage: {
        inputTokens: { total: 100, noCache: 100, cacheRead: 0, cacheWrite: 0 },
        outputTokens: { total: 20, text: 20, reasoning: 0 },
        totalTokens: 120,
      },
      warnings: [],
    };
  },
  async doStream(): Promise<never> { throw new Error('This reproduction does not stream.'); },
};
