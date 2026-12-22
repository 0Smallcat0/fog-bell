/** Runs the inspections of a real IntelliJ IDEA without its window and fails on any finding. */
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

interface Problem { readonly file: string; readonly line: number; readonly description: string }

const home = process.env['IDEA_HOME'];
if (!home) throw new Error('Set IDEA_HOME to an unpacked IntelliJ IDEA for Linux (the folder that holds bin/inspect.sh).');
const root = fileURLToPath(new URL('../', import.meta.url));
const out = mkdtempSync(join(tmpdir(), 'fog-bell-inspect-'));
const run = spawnSync(join(home, 'bin/inspect.sh'), [root, join(root, 'tools/inspections.xml'), out, '-v1', '-format', 'json'], { encoding: 'utf8' });
// Every run writes this file. Without it the IDE never got to the code, and silence would look like a pass.
if (!readdirSync(out).includes('.descriptions.json')) throw new Error(`The inspection did not finish.\n${run.stdout}\n${run.stderr}`);

const found = readdirSync(out).filter((f) => f.endsWith('.json') && !f.startsWith('.')).flatMap((f) => {
  const { problems } = JSON.parse(readFileSync(join(out, f), 'utf8')) as { problems: Problem[] };
  return problems.map((p) => `${p.file.replace('file://$PROJECT_DIR$/', '')}:${p.line}  ${f.slice(0, -5)}: ${p.description}`);
});
rmSync(out, { recursive: true });
console.log(found.length === 0 ? 'IntelliJ IDEA found nothing.' : found.join('\n'));
process.exitCode = found.length === 0 ? 0 : 1;
