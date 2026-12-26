// PostToolUse hook: after the agent edits a file, run ESLint --fix on that file only.
// Claude Code sends the tool call as JSON on stdin. Exit code 2 sends stderr back to the
// agent, so it sees the remaining lint errors and fixes them in the next step.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

const vhod = JSON.parse(readFileSync(0, 'utf8') || '{}');
const datoteka = vhod.tool_input?.file_path;
if (!datoteka || !/\.(js|mjs|vue)$/.test(datoteka)) process.exit(0);

const koren = process.env.CLAUDE_PROJECT_DIR || vhod.cwd || process.cwd();
const relativna = path.relative(koren, path.resolve(koren, datoteka)).split(path.sep).join('/');
const [paket] = relativna.split('/');

// Lint only files inside backend/, frontend/, mcp-server/ or e2e/, each with its own ESLint config
if (!['backend', 'frontend', 'mcp-server', 'e2e'].includes(paket)) process.exit(0);
const mapa = path.join(koren, paket);
if (!existsSync(path.join(mapa, 'node_modules', '.bin'))) {
  console.error(`lint-changed: ${paket}/node_modules missing, run "npm install" in ${paket}`);
  process.exit(0);
}

const znotrajPaketa = relativna.slice(paket.length + 1);
const rezultat = spawnSync('npx', ['eslint', '--fix', znotrajPaketa], {
  cwd: mapa,
  encoding: 'utf8',
  shell: process.platform === 'win32', // npx is npx.cmd on Windows
});

if (rezultat.status !== 0) {
  console.error(`ESLint found problems in ${relativna}:\n${rezultat.stdout}${rezultat.stderr}`);
  process.exit(2);
}
