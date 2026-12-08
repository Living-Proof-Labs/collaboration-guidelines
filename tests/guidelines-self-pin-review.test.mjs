// SPDX-License-Identifier: Apache-2.0
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';

const root = path.resolve(import.meta.dirname, '..');
const REPO = 'Living-Proof-Labs/collaboration-guidelines';
const config = JSON.parse(readFileSync(path.join(root, 'renovate.json'), 'utf8'));
const preset = JSON.parse(readFileSync(path.join(root, 'renovate-preset.json'), 'utf8'));
const lock = JSON.parse(readFileSync(path.join(root, 'docs-brand.lock.json'), 'utf8'));




test('the shared preset keeps docs-brand updates disabled and the brand lock stays pinned', () => {
  const brandRules = preset.packageRules.filter(rule => (rule.matchDepTypes ?? []).includes('docs-brand'));
  assert.equal(brandRules.length, 1);
  assert.equal(brandRules[0].enabled, false);
  assert.equal(lock.repository, REPO);
  assert.match(lock.version, /^v\d+\.\d+\.\d+$/);
  assert.match(lock.commit, /^[0-9a-f]{40}$/);
  assert.match(lock.sha256, /^[0-9a-f]{64}$/);
});

test('the working-tree preset automerges every update type, including majors, and holds docs-brand', () => {
  assert.equal(preset.automerge, true);
  assert.equal(preset.platformAutomerge, true);
  assert.equal(Object.prototype.hasOwnProperty.call(preset, 'ignoreTests'), false);
  const major = preset.packageRules.filter(rule => (rule.matchUpdateTypes ?? []).includes('major'));
  assert.equal(major.length, 1);
  assert.deepEqual(major[0].matchUpdateTypes, ['major']);
  assert.equal(major[0].automerge, true);
  assert.equal(major[0].platformAutomerge, true);
  assert.equal(Object.prototype.hasOwnProperty.call(major[0], 'ignoreTests'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(major[0], 'excludeDepTypes'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(major[0], 'schedule'), false);
  for (const rule of preset.packageRules) {
    assert.equal(Object.prototype.hasOwnProperty.call(rule, 'ignoreTests'), false, rule.description);
  }
  const brand = preset.packageRules.filter(rule => (rule.matchDepTypes ?? []).includes('docs-brand'));
  assert.equal(brand.length, 1);
  assert.ok(preset.packageRules.indexOf(major[0]) < preset.packageRules.indexOf(brand[0]));
  assert.equal(brand[0].enabled, false);
  assert.equal(brand[0].automerge, false);
  assert.equal(brand[0].platformAutomerge, false);
  const internal = preset.packageRules.at(-1);
  assert.match(internal.description, /Living Proof Labs releases/);
  assert.deepEqual(internal.schedule, ['at any time']);
  assert.equal(Object.prototype.hasOwnProperty.call(internal, 'automerge'), false);
});


test('the repository disables Renovate updates to its own preset pin only', () => {
  const rules = (config.packageRules ?? []).filter(rule => (rule.matchPackageNames ?? []).includes(REPO));
  assert.equal(rules.length, 1);
  const [rule] = rules;
  assert.equal(config.packageRules.at(-1), rule, 'the local override must take precedence');
  assert.deepEqual(rule.matchManagers, ['renovate-config']);
  assert.deepEqual(rule.matchFileNames, ['renovate.json']);
  assert.deepEqual(rule.matchPackageNames, [REPO]);
  assert.equal(rule.enabled, false);
});

test('the repository extends a #215 level preset at a full release tag without a local schedule', () => {
  assert.equal(Object.prototype.hasOwnProperty.call(config, 'schedule'), false);
  for (const rule of config.packageRules ?? []) {
    assert.equal(Object.prototype.hasOwnProperty.call(rule, 'schedule'), false);
  }
  const batching = JSON.parse(readFileSync(path.join(root, 'renovate-batching.json'), 'utf8'));
  const levels = Object.keys(batching);
  assert.ok(levels.length > 0);
  const selfRefs = (config.extends ?? []).filter(ref => ref.startsWith(`github>${REPO}:`));
  assert.equal(selfRefs.length, 1);
  const match = selfRefs[0].match(new RegExp(`^github>${REPO}:renovate-batching/([a-z]+)#(v\\d+\\.\\d+\\.\\d+)$`));
  assert.ok(match, `expected #215 level preset with full vX.Y.Z tag, got ${selfRefs[0]}`);
  assert.ok(levels.includes(match[1]), `unknown batching level: ${match[1]}`);
});

test('the self-pin release tag exists as a published release', {
  skip: process.env.LIVINGPROOF_NETWORK ? false : 'set LIVINGPROOF_NETWORK=1',
}, async () => {
  const selfRef = (config.extends ?? []).find(ref => ref.startsWith(`github>${REPO}:`));
  const tag = selfRef?.split('#')[1];
  assert.match(tag ?? '', /^v\d+\.\d+\.\d+$/);
  const response = await fetch(`https://api.github.com/repos/${REPO}/releases/tags/${tag}`, {
    headers: { Accept: 'application/vnd.github+json' },
  });
  assert.equal(response.status, 200, `expected published release for ${tag}, got HTTP ${response.status}`);
});
