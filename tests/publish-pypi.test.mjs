// SPDX-License-Identifier: Apache-2.0
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync, symlinkSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { verify } from '../.github/actions/publish-pypi/verify.mjs';
import { sha256File } from '../.github/actions/publish-draft-release/publish.mjs';
const env = { GITHUB_EVENT_NAME: 'workflow_dispatch', GITHUB_REF: 'refs/heads/main', GITHUB_REF_PROTECTED: 'true' };
function fixture(fn) {
  const dir = mkdtempSync(join(tmpdir(), 'pypi-verified-'));
  try {
    const names = ['sample-1.0.0-py3-none-any.whl', 'sample-1.0.0.tar.gz'];
    for (const name of names) writeFileSync(join(dir, name), name);
    const sums = names.map(name => `${sha256File(join(dir, name))}  ${name}`).join('\n');
    fn(dir, sums, names);
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
test('actual action entry verifies transferred bytes without changing them', () => fixture((dir, sums, names) => {
  const result = spawnSync(process.execPath, ['.github/actions/publish-pypi/verify.mjs'], {
    env: { ...process.env, ...env, PYPI_PACKAGES_DIRECTORY: dir, PYPI_CHECKSUMS: sums }, encoding: 'utf8',
  });
  assert.equal(result.status, 0, result.stderr);
  for (const name of names) assert.equal(readFileSync(join(dir, name), 'utf8'), name);
  verify(dir, sums, { ...env, GITHUB_EVENT_NAME: 'push' });
}));
for (const change of [{ GITHUB_EVENT_NAME: 'pull_request' }, { GITHUB_EVENT_NAME: 'pull_request_target' },
  { GITHUB_EVENT_NAME: 'workflow_run' }, { GITHUB_REF: 'refs/tags/v1.0.0' },
  { GITHUB_REF: 'refs/heads/topic' }, { GITHUB_REF_PROTECTED: 'false' }]) {
  test(`rejects unsafe context ${JSON.stringify(change)}`, () => fixture((dir, sums) => {
    assert.throws(() => verify(dir, sums, { ...env, ...change }), /protected main/);
  }));
}
for (const kind of ['tamper', 'extra', 'missing', 'symlink', 'duplicate', 'path', 'no-source']) {
  test(`rejects ${kind}`, () => fixture((dir, sums, names) => {
    if (kind === 'tamper') writeFileSync(join(dir, names[0]), 'changed');
    if (kind === 'extra') writeFileSync(join(dir, 'extra.whl'), 'extra');
    if (kind === 'missing' || kind === 'symlink') rmSync(join(dir, names[0]));
    if (kind === 'symlink') symlinkSync(names[1], join(dir, names[0]));
    if (kind === 'duplicate') sums += `\n${sums.split('\n')[0]}`;
    if (kind === 'path') sums = sums.replace('  sample-', '  ../sample-');
    if (kind === 'no-source') sums = sums.split('\n')[0];
    assert.throws(() => verify(dir, sums, env));
  }));
}
test('composite keeps OIDC in caller and validates before pinned publisher', () => {
  const action = readFileSync('.github/actions/publish-pypi/action.yml', 'utf8');
  assert.match(action, /using: composite/);
  assert(action.indexOf('/verify.mjs') < action.indexOf('pypa/gh-action-pypi-publish@7245906fb61fa33a13554f9d5fb856fe61758086'));
  for (const forbidden of ['password:', 'skip-existing:', 'repository-url:', 'workflow_call:', 'token:']) assert(!action.includes(forbidden));
});

test('onboarding keeps verification read-only and OIDC job repository-local', async () => {
  const { parse } = await import('../.github/actions/semantic-release/node_modules/yaml/dist/index.js');
  const docs = readFileSync('docs/pypi-publication.md', 'utf8');
  const example = parse(docs.split('```yaml\n')[1].split('```')[0])['publish-pypi'];
  assert.equal(example.needs, 'verify-release');
  assert.match(example.if, /github\.ref == 'refs\/heads\/main'/);
  assert.match(example.if, /github\.ref_protected/);
  assert.match(example.if, /needs\.verify-release\.result == 'success'/);
  assert.equal(example.environment, 'pypi');
  assert.deepEqual(example.permissions, { 'id-token': 'write' });
  assert.equal(example.steps.length, 2);
  assert.match(example.steps[0].uses, /^actions\/download-artifact@[0-9a-f]{40}$/);
  assert.deepEqual(Object.keys(example.steps[0].with).sort(), ['name', 'path']);
  assert.equal(example.steps[1].with.checksums, '${{ needs.verify-release.outputs.checksums }}');
  assert(!example.steps.some(step => step.run || step.uses.includes('checkout')));
});
