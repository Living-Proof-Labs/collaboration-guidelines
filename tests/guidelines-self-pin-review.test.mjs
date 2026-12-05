// SPDX-License-Identifier: Apache-2.0
// The repository's own Renovate preset pin, checked by shape and by a floor rather
// than one frozen version (Vera review of #86; replaces the v9.4.0-only check from
// #84, which went stale on the next bump). v9.5.0 is the first release with
// rebaseWhen: "conflicted" (.github#103), so the self-pin must not go below it.
// LIVINGPROOF_NETWORK=1 also reads the pinned release and its preset.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { GUIDELINES_REPO as REPO, guidelinesPreset } from './helpers/guidelines-preset.mjs';

const root = path.resolve(import.meta.dirname, '..');
const FLOOR = [9, 5, 0];
const config = JSON.parse(readFileSync(path.join(root, 'renovate.json'), 'utf8'));
const preset = JSON.parse(readFileSync(path.join(root, 'renovate-preset.json'), 'utf8'));
const lock = JSON.parse(readFileSync(path.join(root, 'docs-brand.lock.json'), 'utf8'));
const skipNetwork = process.env.LIVINGPROOF_NETWORK ? false : 'set LIVINGPROOF_NETWORK=1';

const pin = guidelinesPreset(config);
const pinnedVersion = () => pin.tag.slice(1).split('.').map(Number);

function atLeast(version, floor) {
  for (let i = 0; i < 3; i += 1) {
    if (version[i] !== floor[i]) return version[i] > floor[i];
  }
  return true;
}

test('the only guidelines preset pin is a full release tag at or above v9.5.0', () => {
  const version = pinnedVersion();
  assert.ok(atLeast(version, FLOOR), `v${version.join('.')} is below v${FLOOR.join('.')}`);
  assert.equal(atLeast([9, 4, 9], FLOOR), false);
  assert.equal(atLeast([10, 0, 0], FLOOR), true);
});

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

test('the pinned release is published and its preset matches the adopted automerge policy', { skip: skipNetwork }, async () => {
  const { tag, lane } = pin;
  const headers = { Accept: 'application/vnd.github+json' };
  if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  const release = await (await fetch(`https://api.github.com/repos/${REPO}/releases/tags/${tag}`, { headers })).json();
  assert.equal(release.tag_name, tag);
  assert.equal(release.draft, false);
  assert.equal(release.prerelease, false);
  async function pinnedFile(file) {
    const raw = await fetch(`https://api.github.com/repos/${REPO}/contents/${file}?ref=${tag}`, {
      headers: { ...headers, Accept: 'application/vnd.github.raw' },
    });
    assert.equal(raw.status, 200);
    return raw.json();
  }
  if (lane) {
    const config = await pinnedFile('renovate-batching.json');
    const [baseline, batch, ...extra] = config[lane]?.extends ?? [];
    assert.equal(baseline, './renovate-preset');
    assert.match(batch, /^\.\/renovate-internal-batch\(\d+-\d+,\d+-\d+\)$/);
    assert.deepEqual(extra, []);
  }
  const pinned = await pinnedFile('renovate-preset.json');
  assert.equal(pinned.rebaseWhen, 'conflicted');
  // v9.6.0 first enables non-major automerge. Earlier supported pins
  // retain their published policy until the consumer deliberately adopts it.
  const automerge = atLeast(pinnedVersion(), [9, 6, 0]);
  assert.equal(pinned.automerge, automerge);
  assert.equal(pinned.platformAutomerge, automerge);
  if (automerge) {
    const major = pinned.packageRules.filter(rule => (rule.matchUpdateTypes ?? []).includes('major'));
    assert.equal(major.length, 1);
    // v9.10.0 enables major automerge under required checks; older pins hold majors.
    const majorAutomerge = atLeast(pinnedVersion(), [9, 10, 0]);
    assert.equal(major[0].automerge, majorAutomerge);
    assert.equal(major[0].platformAutomerge, majorAutomerge);
    const brand = pinned.packageRules.filter(rule => (rule.matchDepTypes ?? []).includes('docs-brand'));
    assert.equal(brand.length, 1);
    assert.equal(brand[0].enabled, false);
    assert.equal(brand[0].automerge, false);
    assert.equal(brand[0].platformAutomerge, false);
  }
});

test('the repository holds its own guidelines pin for review, monthly, so a self-pin cannot cut a release loop', () => {
  // .github#136: v9.6.9, .10, .13, .14, .15 and v9.7.0 were each cut at an automerged self-pin.
  const rules = (config.packageRules ?? []).filter(rule => (rule.matchPackageNames ?? []).includes(REPO));
  assert.equal(rules.length, 1, `expected one local rule for ${REPO}`);
  const [rule] = rules;
  assert.equal(config.packageRules.at(-1), rule, 'the self-pin rule must be last so no later rule restores automerge or the schedule');
  assert.deepEqual(rule.matchPackageNames, [REPO]);
  assert.equal(rule.automerge, false);
  assert.equal(rule.platformAutomerge, false);
  assert.deepEqual(rule.schedule, ['* * 1 * *']);
  if (pin.lane) {
    assert.equal(rule.groupName, 'Guidelines self-pin');
    assert.equal(rule.groupSlug, 'guidelines-self-pin');
  }
  // Local rules apply after the extended preset, whose last rule opens internal releases at any time.
  assert.deepEqual(preset.packageRules.at(-1).schedule, ['at any time']);
});
