// SPDX-License-Identifier: Apache-2.0
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const read = (f) => readFileSync(join(root, f), 'utf8');
const section = (text, heading) => {
  const start = text.indexOf(`\n## ${heading}\n`);
  assert.notEqual(start, -1, `missing section: ${heading}`);
  const end = text.indexOf('\n## ', start + 1);
  return text.slice(start, end === -1 ? undefined : end);
};

test('a blocked step does not stop independent work', () => {
  const doc = read('docs/routine-check.md');
  const preflight = section(doc, 'Hourly preflight');
  const rule = section(doc, 'Blocker detection');
  const board = read('docs/delivery-board.md');
  assert.match(preflight, /Hold only the operation that needs the missing tool/);
  assert.match(rule, /failing check calls for diagnosis and a fix/);
  assert.match(rule, /normal merge queue are not blockers on their own/);
  assert.match(rule, /Try a safe workaround before escalating/);
  assert.match(board, /no prior board approval is\s+needed/);
  assert.match(board, /A failure or code change the owner can address/);
  assert.match(section(doc, 'Scheduled check scope'), /\[Blocker detection\]\(#blocker-detection\)/);
});

test('pacing guidance points at the blocker-detection exception', () => {
  const doc = read('docs/routine-check.md');
  const running = doc.split('\n').find((l) => l.startsWith('| Already-running worker |'));
  assert.match(running, /\[Blocker detection\]\(#blocker-detection\)/);
  assert.match(section(doc, 'Dispatch, collect, and checkpoint'), /does not pause\s+\[Blocker detection\]/);
  assert.match(section(doc, 'Event wakes (issue or pull request)'), /lists actionable\s+findings from \[Blocker detection\]/);
  assert.match(section(read('docs/delivery-board.md'), 'Status check'),
    /\[Blocker detection\]\(routine-check\.md#blocker-detection\)/);
});
