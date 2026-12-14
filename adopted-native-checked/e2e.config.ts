import { web } from '@e2e-dev/web';

export default {
  tests: 'tests/*.e2e.ts', workers: 1, retries: 0,
  cache: 'off', trace: 'off', assertionTimeout: 500,
  targets: [{ name: 'web', engine: web(), app: { url: process.env.APP_URL } }],
};
