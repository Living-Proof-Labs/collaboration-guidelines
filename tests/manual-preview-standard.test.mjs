// SPDX-License-Identifier: Apache-2.0
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('documentation-recipe.md defines the pull request manual preview standard', () => {
  const recipe = readFileSync(path.join(ROOT, 'docs/documentation-recipe.md'), 'utf8');
  const marker = '### Pull request manual preview';
  const start = recipe.indexOf(marker);
  assert.notEqual(start, -1, 'missing ### Pull request manual preview subsection');

  const rest = recipe.slice(start + marker.length);
  const nextHeading = rest.search(/^##+ /m);
  const section = nextHeading === -1 ? rest : rest.slice(0, nextHeading);

  for (const required of [
    'pull_request',
    'contents: read',
    'persist-credentials: false',
    'task manual:setup',
    'task manual:build',
    'task manual:verify',
    'repository-manual-preview-',
    'retention-days: 14',
    'if-no-files-found: error',
    'pr-preview-site',
    'pr/<number>/',
    'same-repository',
    'Fork pull requests',
    'actions: read',
    'repository-manual-pages',
    "latest release's manual",
    'tests/test_action_guards.py',
    'manual-previews.yml',
  ]) {
    assert.ok(section.includes(required), `Pull request manual preview subsection must mention ${required}`);
  }

  assert.match(
    section,
    /https:\/\/github\.com\/Living-Proof-Labs\/livingproof-sim\/blob\/[0-9a-f]{40}\/\.github\/workflows\/manual\.yml/,
    'Pull request manual preview subsection must link livingproof-sim/.github/workflows/manual.yml at a 40-character SHA'
  );
  assert.ok(recipe.includes('### Static asset passthrough'), 'documentation-recipe.md must document static asset passthrough');
  assert.ok(recipe.includes('v2.4.0'), 'documentation-recipe.md must reference the released v2.4.0 build-manual tag');
});

test('manual.md links to the pull request manual preview standard', () => {
  const manual = readFileSync(path.join(ROOT, 'docs/manual.md'), 'utf8');
  assert.match(manual, /documentation-recipe\.md#pull-request-manual-preview/);
});
