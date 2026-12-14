import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync, symlinkSync, copyFileSync, lstatSync, unlinkSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';

const root = dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const base = process.env.E2E_UPSTREAM === undefined ? undefined : resolve(process.env.E2E_UPSTREAM);
const mode = base === undefined ? 'published' : 'upstream';
const runnerRoot = base === undefined ? resolve(dirname(require.resolve('e2e')), '..') : join(base, 'packages/e2e');
const webRoot = base === undefined ? resolve(dirname(require.resolve('@e2e-dev/web')), '..') : join(base, 'packages/web');
const project = join(root, '.projects', mode);
const evidence = join(root, 'verification', mode);
mkdirSync(join(project, 'node_modules/@e2e-dev'), { recursive: true });
mkdirSync(join(project, 'tests'), { recursive: true });
mkdirSync(evidence, { recursive: true });
for (const [name, packageRoot] of [['e2e', runnerRoot], ['@e2e-dev/web', webRoot]]) {
  const destination = join(project, 'node_modules', name);
  try {
    if (!lstatSync(destination).isSymbolicLink()) throw new Error('Expected a generated package symlink: ' + destination);
    unlinkSync(destination);
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  symlinkSync(packageRoot, destination, 'dir');
}
writeFileSync(join(project, 'package.json'), '{"type":"module","private":true}\n');
copyFileSync(join(root, mode === 'published' ? 'tests/repro.e2e.ts' : 'upstream/repro.e2e.ts'), join(project, 'tests/repro.e2e.ts'));
copyFileSync(join(root, 'e2e.config.ts'), join(project, 'e2e.config.ts'));
const html = readFileSync(join(root, 'fixture.html'));
const server = createServer((_req, res) => { res.setHeader('content-type', 'text/html');res.end(html); });
await new Promise((resolve, reject) => { server.once('error', reject);server.listen(0, '127.0.0.1', resolve); });
try {
  const env = { ...process.env, APP_URL: 'http://127.0.0.1:' + server.address().port, E2E_TELEMETRY_DISABLED: '1', E2E_UPDATE_CHECK_DISABLED: '1', CI: '' };
  for (const key of Object.keys(env)) if (/(?:API_KEY|TOKEN|SECRET|PASSWORD|CREDENTIAL)/i.test(key)) delete env[key];
  const child = spawn(process.execPath, [join(runnerRoot, 'dist/cli/bin.js'), 'run', '--reporter', 'json', '--output', '.results'], { cwd: project, env, stdio: ['ignore', 'pipe', 'pipe'] });
  let stdout = '', stderr = '';
  child.stdout.on('data', chunk => { stdout += chunk; });
  child.stderr.on('data', chunk => { stderr += chunk; });
  const exit = await new Promise((resolve, reject) => { child.on('error', reject);child.on('close', resolve); });
  const portable = text => text.replaceAll(pathToFileURL(root).href, '<repro>').replaceAll(root, '<repro>').replaceAll(pathToFileURL(base ?? runnerRoot).href, base === undefined ? '<runner>' : '<upstream>').replaceAll(base ?? runnerRoot, base === undefined ? '<runner>' : '<upstream>');
  writeFileSync(join(evidence, 'stdout.log'), portable(stdout));
  writeFileSync(join(evidence, 'stderr.log'), portable(stderr));
  const report = JSON.parse(portable(stdout));
  const results = report.run.results.map(result => ({
    title: result.titlePath.at(-1), status: result.status,
    errors: result.attempts.flatMap(attempt => attempt.error ? [attempt.error] : []),
    steps: result.attempts.flatMap(attempt => attempt.steps.map(step => ({ api: step.api, status: step.status, label: step.label, error: step.error }))),
  }));
  writeFileSync(join(evidence, 'summary.json'), JSON.stringify({ mode, node: process.version, exit, runErrors: report.run.errors, results }, null, 2) + '\n');
  console.log(JSON.stringify({ exit, results: results.map(result => ({ title: result.title, status: result.status, errors: result.errors.map(error => ({ code: error.code, message: error.message })) })) }, null, 2));
  process.exitCode = exit ?? 1;
} finally { server.closeAllConnections();await new Promise(resolve => server.close(resolve)); }
