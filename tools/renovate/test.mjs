// SPDX-License-Identifier: Apache-2.0
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, mkdirSync, cpSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, describe } from 'node:test';
import { GUIDELINES_REPO, guidelinesPreset } from '../../tests/helpers/guidelines-preset.mjs';
import { extractPackageFile as configExtract } from '/usr/local/renovate/dist/modules/manager/renovate-config/extract.js';
import { extractPackageFile as regexExtract } from '/usr/local/renovate/dist/modules/manager/custom/regex/index.js';
import { extractPackageFile as actionsExtract } from '/usr/local/renovate/dist/modules/manager/github-actions/extract.js';
import { extractPackageFile as dockerExtract } from '/usr/local/renovate/dist/modules/manager/dockerfile/extract.js';
import { extractAllPackageFiles as pipExtract } from '/usr/local/renovate/dist/modules/manager/pip-compile/extract.js';
import { extractPackageFile as npmExtract } from '/usr/local/renovate/dist/modules/manager/npm/extract/index.js';
import { doAutoReplace } from '/usr/local/renovate/dist/workers/repository/update/branch/auto-replace.js';
import { GlobalConfig } from '/usr/local/renovate/dist/config/global.js';
import { init } from '/usr/local/renovate/dist/logger/index.js';
import { applyPackageRules } from '/usr/local/renovate/dist/util/package-rules/index.js';
import { extractPackageFile as pep621Extract } from '/usr/local/renovate/dist/modules/manager/pep621/extract.js';
import { resolveRangeStrategy } from '/usr/local/renovate/dist/workers/repository/process/lookup/range-strategy.js';
import { generateUpdate } from '/usr/local/renovate/dist/workers/repository/process/lookup/generate.js';
import { api as pep440 } from '/usr/local/renovate/dist/modules/versioning/pep440/index.js';
import { calcLimit, counts, isLimitReached, setCount } from '/usr/local/renovate/dist/workers/global/limits.js';
import '../docs-brand/test.mjs';
import './docs-brand-review.test.mjs';
import {previous as brandPrevious, get as brandGet} from '../docs-brand/test.mjs';
import {getCustomEnv, setCustomEnv} from '/usr/local/renovate/dist/util/env.js';
import {upgrade as brandUpgrade, verify as brandVerify} from '../docs-brand/lock.mjs';
import {writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {initRepo, getRepoStatus} from '/usr/local/renovate/dist/util/git/index.js';
import {postUpgradeCommandsExecutor} from '/usr/local/renovate/dist/workers/repository/update/branch/execute-post-upgrade-commands.js';
// Exercise the pinned official implementation, not a JavaScript approximation of RE2.
await init();
const read = (file) => readFileSync(file, 'utf8');
const preset = JSON.parse(read('renovate-preset.json'));
const [markdown, task] = preset.customManagers;
const fixture = read('tools/renovate/fixtures/AGENTS.md');
const work = mkdtempSync(join(tmpdir(), 'renovate-test-'));
GlobalConfig.set({localDir: work, cacheDir: join(work, 'cache')});
async function update(content, file, config) {
  const extracted = regexExtract(content, file, config);
  for (const [depIndex, dep] of extracted.deps.entries()) {
    content = await doAutoReplace({...config, ...dep, manager: 'regex', packageFile: file, depIndex, newValue: 'v4.2.2', autoReplaceGlobalMatch: true}, content, false);
    assert.equal(typeof content, 'string');
  }
  return content;
}

describe('Shared preset policy', () => {
test('rebases only when a branch conflicts and automerges every update type through the platform', () => {
  assert.equal(preset.rebaseWhen, 'conflicted');
  assert.equal(preset.automerge, true);
  assert.equal(preset.platformAutomerge, true);
  assert.equal(Object.prototype.hasOwnProperty.call(preset, 'ignoreTests'), false);
  const major = preset.packageRules.find(rule => (rule.matchUpdateTypes ?? []).includes('major'));
  assert.ok(major, 'expected a major-update package rule');
  assert.deepEqual(major.matchUpdateTypes, ['major']);
  assert.equal(major.automerge, true);
  assert.equal(major.platformAutomerge, true);
  assert.equal(Object.prototype.hasOwnProperty.call(major, 'ignoreTests'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(major, 'excludeDepTypes'), false);
  assert.equal(major.schedule, undefined);
  for (const rule of preset.packageRules) {
    assert.equal(Object.prototype.hasOwnProperty.call(rule, 'ignoreTests'), false, rule.description);
  }
  const brand = preset.packageRules.find(rule => (rule.matchDepTypes ?? []).includes('docs-brand'));
  assert.ok(preset.packageRules.indexOf(major) < preset.packageRules.indexOf(brand));
  assert.equal(brand.automerge, false);
  assert.equal(brand.platformAutomerge, false);
  assert.equal(brand.enabled, false);
  assert.equal(preset.packageRules.at(-1).description.startsWith('Living Proof Labs releases'), true);
});
test('no package rule re-enables behind-base or automatic rebasing', () => {
  assert.equal(Object.prototype.hasOwnProperty.call(preset, 'rebaseWhen'), true);
  assert.equal(preset.rebaseWhen, 'conflicted');
  for (const rule of preset.packageRules) {
    assert.equal(rule.rebaseWhen, undefined, rule.description);
  }
});
});

describe('Renovate extraction contracts', () => {
test('official regex manager extracts repeated full tags and preserves fragment', () => {
  const result = regexExtract(fixture, 'AGENTS.md', markdown);
  assert.equal(result.deps.length, 2);
  assert.deepEqual(result.deps.map(d => [d.depName, d.currentValue, d.datasource]), Array(2).fill(['Living-Proof-Labs/collaboration-guidelines', 'v4.1.0', 'github-releases']));
  assert.match(result.deps[0].replaceString, /#move-work-forward/);
});

test('official replacement updates label and URL together, leaving history and unmarked fences byte-identical', async () => {
  const output = await update(fixture, 'AGENTS.md', markdown);
  assert.equal(output, fixture.replaceAll('v4.1.0', 'v4.2.2'));
  assert.equal(regexExtract(output, 'AGENTS.md', markdown).deps.every(d => d.currentValue === 'v4.2.2'), true);
});

test('Task variable updates without touching schema, historical variable or command', async () => {
  const input = read('tools/renovate/fixtures/Taskfile.yml');
  assert.equal(await update(input, 'Taskfile.yml', task), input.replace('v4.1.0', 'v4.2.2'));
});

test('unmarked, foreign, moving, partial, prerelease and non-SemVer references are excluded', () => {
  assert.equal(regexExtract(fixture.replaceAll('<!-- renovate: guidelines -->', ''), 'AGENTS.md', markdown), null);
  for (const value of ['main', 'latest', 'v4', 'v4.1', 'v4.1.0-rc.1', 'release-4.1.0']) {
    assert.equal(regexExtract(fixture.replaceAll('v4.1.0', value), 'AGENTS.md', markdown), null, value);
    assert.equal(regexExtract(read('tools/renovate/fixtures/Taskfile.yml').replace('v4.1.0', value), 'Taskfile.yml', task), null, value);
  }
  assert.equal(regexExtract(fixture.replaceAll('Living-Proof-Labs/collaboration-guidelines', 'other/repository'), 'AGENTS.md', markdown), null);
});

test('CRLF input updates without changing line endings', async () => {
  const input = fixture.replaceAll('\n', '\r\n');
  assert.equal(await update(input, 'AGENTS.md', markdown), input.replaceAll('v4.1.0', 'v4.2.2'));
});

test('native workflow and custom documentation receive the same group and automerge non-major updates', async () => {
  const content = 'jobs:\n  release:\n    uses: Living-Proof-Labs/collaboration-guidelines/.github/workflows/semantic-release.yml@v4.1.0\n';
  const native = await actionsExtract(content, '.github/workflows/release.yml', {});
  const custom = regexExtract(fixture, 'AGENTS.md', markdown);
  for (const dep of [native.deps[0], custom.deps[0]]) {
    const rule = await applyPackageRules({...preset, ...dep, packageName: dep.packageName ?? dep.depName, updateType: 'patch'}, 'test');
    assert.equal(rule.groupName, 'collaboration guidelines');
    assert.equal(rule.automerge, true);
    assert.equal(rule.platformAutomerge, true);
    assert.equal(new RegExp(rule.allowedVersions.slice(1,-1)).test('v4.2.2'), true);
    assert.equal(new RegExp(rule.allowedVersions.slice(1,-1)).test('v4.2.2-rc.1'), false);
  }
});

test('major updates automerge the same way as other updates and do not skip checks', async () => {
  const content = 'jobs:\n  release:\n    uses: Living-Proof-Labs/collaboration-guidelines/.github/workflows/semantic-release.yml@v4.1.0\n';
  const native = await actionsExtract(content, '.github/workflows/release.yml', {});
  const dep = { ...preset, ...native.deps[0], packageName: native.deps[0].packageName ?? native.deps[0].depName };
  const local = JSON.parse(read('renovate.json'));
  for (const updateType of ['major', 'minor', 'pin', 'digest']) {
    const allowed = await applyPackageRules({ ...dep, updateType }, 'test');
    assert.equal(allowed.automerge, true, updateType);
    assert.equal(allowed.platformAutomerge, true, updateType);
    assert.notEqual(allowed.ignoreTests, true, updateType);
    if (updateType === 'major') assert.equal(allowed.groupName, 'collaboration guidelines');
  }
  const workflow = await applyPackageRules({ ...dep, manager: 'github-actions', packageFile: '.github/workflows/release.yml', updateType: 'major', packageRules: [...preset.packageRules, ...local.packageRules] }, 'test');
  assert.equal(workflow.automerge, true);
  assert.equal(workflow.platformAutomerge, true);
  assert.notEqual(workflow.enabled, false);
});

test('native configuration manager keeps the shared preset current through tag updates', async () => {
  assert.ok(preset.enabledManagers.includes('renovate-config'));
  const input = JSON.stringify({
    extends: ['config:recommended', 'github>Living-Proof-Labs/collaboration-guidelines:renovate-preset#v7.8.2'],
    enabledManagers: ['renovate-config', 'pep621'],
    ignorePaths: ['tests/fixtures/**'],
  }, null, 2) + '\n';
  const result = configExtract(input, 'renovate.json');
  const dep = result.deps.find(d => d.depName === 'Living-Proof-Labs/collaboration-guidelines');
  assert.equal(dep.currentValue, 'v7.8.2');
  assert.equal(dep.datasource, 'github-tags');
  const rule = await applyPackageRules({...preset, ...dep, packageName: dep.depName, manager: 'renovate-config'}, 'test');
  assert.deepEqual(rule.schedule, ['at any time']);
  assert.equal(rule.groupName, 'collaboration guidelines');
  assert.equal(rule.automerge, true);
  assert.equal(rule.platformAutomerge, true);
  assert.equal(rule.prConcurrentLimit, 0);
  const major = await applyPackageRules({...preset, ...dep, packageName: dep.depName, manager: 'renovate-config', updateType: 'major'}, 'test');
  assert.equal(major.automerge, true);
  assert.equal(major.platformAutomerge, true);
  assert.notEqual(major.ignoreTests, true);
  assert.deepEqual(major.schedule, ['at any time']);
  const output = await doAutoReplace({...rule, packageFile: 'renovate.json', depIndex: result.deps.indexOf(dep), newValue: 'v7.10.4', autoReplaceGlobalMatch: true}, input, false);
  assert.equal(output, input.replace('v7.8.2', 'v7.10.4'));
  const actualConfig = read('renovate.json');
  const sharedDependencies = (source) => configExtract(source, 'renovate.json').deps
    .filter(d => d.depName?.toLowerCase() === GUIDELINES_REPO.toLowerCase());
  const config = JSON.parse(actualConfig);
  const { tag } = guidelinesPreset(config);
  const selfPins = sharedDependencies(actualConfig);
  assert.equal(selfPins.length, 1);
  assert.equal(selfPins[0].depName, GUIDELINES_REPO);
  assert.equal(selfPins[0].currentValue, tag);
  assert.equal(selfPins[0].datasource, 'github-tags');
  for (const repo of [GUIDELINES_REPO, GUIDELINES_REPO.toLowerCase()]) {
    const withAlias = { ...config, extends: [...config.extends, `github>${repo}//renovate-preset#${tag}`] };
    assert.equal(sharedDependencies(JSON.stringify(withAlias)).length, 2);
    assert.throws(() => guidelinesPreset(withAlias), /expected one guidelines preset pin/);
  }
});

test('the local rule disables only the Guidelines preset self-update', async () => {
  const config = JSON.parse(read('renovate.json'));
  const deps = configExtract(read('renovate.json'), 'renovate.json').deps;
  const dep = deps.find(item => item.depName.toLowerCase() === 'living-proof-labs/collaboration-guidelines');
  assert.ok(dep);
  const input = { ...config, ...dep, packageName: dep.depName, manager: 'renovate-config', packageFile: 'renovate.json', enabled: true };
  assert.equal((await applyPackageRules(input, 'test')).enabled, false);
  assert.equal((await applyPackageRules({ ...input, manager: 'github-actions' }, 'test')).enabled, true);
  assert.equal((await applyPackageRules({ ...input, packageName: 'another-org/another-preset' }, 'test')).enabled, true);
  assert.equal((await applyPackageRules({ ...input, packageFile: 'fixtures/renovate.json' }, 'test')).enabled, true);
});

test('native Docker extraction retains readable tag and existing digest', async () => {
  const dockerfile = read('Dockerfile');
  const source = dockerfile.match(/^FROM node:([^@\s]+)@(sha256:[a-f0-9]{64})\b/m);
  assert.ok(source, 'expected a readable tag and digest on the Node base image');
  const result = await dockerExtract(dockerfile, 'Dockerfile', {});
  const dep = result.deps.find(d => d.depName === 'node');
  assert.equal(dep.currentValue, source[1]);
  assert.equal(dep.currentDigest, source[2]);
});

test('native npm extraction discovers committed lock and exact dependency versions', async () => {
  for (const file of ['package.json', 'package-lock.json']) cpSync(file, join(work, file));
  const result = await npmExtract(read('package.json'), 'package.json', {});
  assert.ok(result.deps.some(d => d.depName === 'yaml' && d.currentValue === '2.8.1'));
  assert.equal(result.managerData.npmLock, 'package-lock.json');
  const lock = JSON.parse(read('package-lock.json'));
  assert.equal(lock.packages['node_modules/yaml'].version, '2.8.1');
  assert.ok(lock.packages['node_modules/yaml'].integrity);
});

test('native pip-compile links uv hash lock to its five exact input pins', async () => {
  const path = 'templates/generated-docs';
  mkdirSync(join(work,path), {recursive:true});
  for (const file of ['requirements.in','requirements.lock']) cpSync(`${path}/${file}`, join(work,path,file));
  const result = await pipExtract({}, [`${path}/requirements.lock`]);
  assert.equal(result.length, 1);
  assert.equal(result[0].packageFile, `${path}/requirements.in`);
  const pins = read(`${path}/requirements.in`).split('\n')
    .map(line => line.trim()).filter(line => line && !line.startsWith('#'))
    .map(line => {
      const match = /^([A-Za-z0-9_.-]+)(==[^\s;]+)$/.exec(line);
      assert.ok(match, `expected an exact input pin: ${line}`);
      return [match[1].toLowerCase(), match[2]];
    }).sort();
  assert.equal(pins.length, 5);
  const assertPins = deps => {
    const direct = deps.filter(d => d.depType !== 'indirect');
    assert.deepEqual(direct.map(d => [d.depName.toLowerCase(), d.currentValue]).sort(), pins);
    for (const dep of direct) {
      assert.equal(dep.currentValue, `==${dep.lockedVersion}`, `${dep.depName}: input must match hashed lock`);
    }
  };
  assertPins(result[0].deps);
  // A stale or incorrectly extracted version must still fail this assertion.
  const mismatched = structuredClone(result[0].deps);
  mismatched.find(d => d.depType !== 'indirect').currentValue = '==0.0.0-mismatch';
  assert.throws(() => assertPins(mismatched), {code: 'ERR_ASSERTION'});
  // Preserve the correct input constraint and corrupt only each locked version.
  for (const [index, dep] of result[0].deps.entries()) {
    if (dep.depType === 'indirect') continue;
    const staleLock = structuredClone(result[0].deps);
    staleLock[index].lockedVersion = '0.0.0-mismatch';
    assert.throws(() => assertPins(staleLock), {code: 'ERR_ASSERTION'});
  }
  assert.deepEqual(result[0].lockFiles, [`${path}/requirements.lock`]);
  assert.match(read(`${path}/requirements.lock`), /--hash=sha256:/);
});

test('native pip-compile resolves the repository manual lock header to its input', async () => {
  const path = 'tools/manual';
  const header = read(`${path}/requirements.lock`);
  assert.match(header, /^# {4}uv pip compile tools\/manual\/requirements\.in --generate-hashes --output-file=tools\/manual\/requirements\.lock$/m);
  assert.doesNotMatch(header, /(^|\s)-o(\s|=)/);
  mkdirSync(join(work,path), {recursive:true});
  for (const file of ['requirements.in','requirements.lock']) cpSync(`${path}/${file}`, join(work,path,file));
  const result = await pipExtract({}, [`${path}/requirements.lock`]);
  assert.equal(result.length, 1);
  assert.equal(result[0].packageFile, `${path}/requirements.in`);
  assert.deepEqual(result[0].lockFiles, [`${path}/requirements.lock`]);
  assert.equal(result[0].deps.filter(d => d.depType !== 'indirect').length, 3);
  for (const [name, version] of [['zensical', '==0.0.73'], ['pytest', '==8.4.2'], ['playwright', '==1.64.1']]) {
    assert.ok(result[0].deps.some(d => d.depName.toLowerCase() === name && d.currentValue === version), name);
  }
});

test('file allowlist excludes history, nested Taskfiles and the fixtures themselves', () => {
  const matches = (patterns, path) => patterns.some(p => new RegExp(p.slice(1,-1)).test(path));
  for (const path of ['AGENTS.md', 'README.md', 'docs/dependency-pins.md']) assert.ok(matches(markdown.managerFilePatterns,path));
  for (const path of ['docs/adr/0002.md', 'docs/dependency-updates.md', 'tools/renovate/fixtures/AGENTS.md']) assert.ok(!matches(markdown.managerFilePatterns,path));
  assert.ok(matches(task.managerFilePatterns, 'Taskfile.yml'));
  assert.ok(!matches(task.managerFilePatterns, 'nested/Taskfile.yml'));
  assert.ok(preset.ignorePaths.includes('tools/renovate/fixtures/**'));
});

test('third-party Actions retain SHA integrity pins', async () => {
  // Validate the pin shape rather than a frozen digest, so Renovate digest updates keep passing.
  const pinned = (dep) => /^[0-9a-f]{40}$/.test(dep.currentDigest ?? '') && /^v\d+(\.\d+){0,2}$/.test(dep.currentValue ?? '');
  for (const file of ['.github/workflows/generated-docs.yml', '.github/workflows/host.yml', '.github/workflows/renovate.yml']) {
    const result = await actionsExtract(read(file), file, {});
    const thirdParty = result.deps.filter(d => d.datasource === 'github-tags' && !/^living-proof-labs\//i.test(d.depName));
    assert.ok(thirdParty.some(d => d.depName === 'dorny/test-reporter'), file);
    for (const dep of thirdParty) assert.ok(pinned(dep), `${file}: ${dep.depName}@${dep.currentDigest ?? dep.currentValue}`);
  }
  const unpinned = await actionsExtract('jobs:\n  t:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: dorny/test-reporter@v2.1.1\n      - uses: actions/checkout@1234abcd # v4\n', 'fixture.yml', {});
  const actions = unpinned.deps.filter(d => d.datasource === 'github-tags');
  assert.equal(actions.length, 2);
  for (const dep of actions) assert.ok(!pinned(dep), dep.depName);
});

test('replacement reconciles stale display tag while preserving version-like path fragments', async () => {
  const input = fixture.replace('[Working guidelines v4.1.0]', '[Working guidelines v2.0.0]').replace('#move-work-forward', '#v4.1.0');
  const output = await update(input, 'AGENTS.md', markdown);
  assert.ok(output.includes('[Working guidelines v4.2.2]'));
  assert.ok(output.includes('/blob/v4.2.2/AGENTS.md#v4.1.0)'));
});

test('published Living Proof Labs dependencies are unscheduled; third parties keep Monday', async () => {
  const internal = preset.packageRules.at(-1);
  assert.equal(preset.packageRules[0].schedule, undefined);
  assert.deepEqual(internal.schedule, ['at any time']);
  assert.equal(internal.prHourlyLimit, 0);
  assert.equal(internal.prConcurrentLimit, 0);
  assert.equal(internal.branchConcurrentLimit, undefined);
  const resolved = (dep) => applyPackageRules({...preset, ...dep, packageName: dep.packageName ?? dep.depName}, 'test');
  const guidelines = await resolved({depName: 'Living-Proof-Labs/collaboration-guidelines', datasource: 'github-releases'});
  assert.equal(guidelines.groupName, 'collaboration guidelines');
  assert.deepEqual(guidelines.schedule, ['at any time']);
  assert.equal(guidelines.prHourlyLimit, 0);
  assert.equal(guidelines.prConcurrentLimit, 0);
  for (const depName of ['Living-Proof-Labs/some-action', 'living-proof-labs/some-action', 'ghcr.io/living-proof-labs/tooling', 'ghcr.io/living-proof-labs/nested/tooling', 'ghcr.io/Living-Proof-Labs/Tooling', '@living-proof-labs/sdk', '@Living-Proof-Labs/SDK']) {
    const rule = await resolved({depName});
    assert.deepEqual(rule.schedule, ['at any time'], depName);
    assert.equal(rule.prHourlyLimit, 0, depName);
    assert.equal(rule.prConcurrentLimit, 0, depName);
    assert.equal(rule.groupName, undefined, depName);
  }
  for (const sourceUrl of ['https://github.com/Living-Proof-Labs/livingproof-common', 'https://github.com/living-proof-labs/livingproof-common.git', 'https://github.com/Living-Proof-Labs/livingproof-common/tree/main']) {
    const rule = await resolved({depName: 'livingproof-common', sourceUrl});
    assert.deepEqual(rule.schedule, ['at any time'], sourceUrl);
    assert.equal(rule.prHourlyLimit, 0, sourceUrl);
  }
  // PyPI pages may omit sourceUrl; match those packages by name (#204).
  for (const depName of ['livingproof-common', 'livingproof-sim-mujoco', 'livingproof-capability-report', 'livingproof-verifier']) {
    const rule = await resolved({depName, manager: 'pep621', datasource: 'pypi'});
    assert.deepEqual(rule.schedule, ['at any time'], depName);
    assert.equal(rule.prHourlyLimit, 0, depName);
    assert.equal(rule.prConcurrentLimit, 0, depName);
  }
  for (const dep of [
    {depName: 'actions/checkout'},
    {depName: 'go-task/setup-task'},
    {depName: 'dorny/test-reporter'},
    {depName: 'actions/upload-artifact'},
    {depName: 'ghcr.io/astral-sh/uv', sourceUrl: 'https://github.com/astral-sh/uv'},
    {depName: 'python', sourceUrl: 'https://github.com/docker-library/python'},
    {depName: 'pytest', sourceUrl: 'https://github.com/pytest-dev/pytest'},
    {depName: 'jsonschema', sourceUrl: 'https://github.com/python-jsonschema/jsonschema'},
    {depName: 'ruff', sourceUrl: 'https://github.com/astral-sh/ruff'},
    {depName: 'numpy', manager: 'pep621', datasource: 'pypi'},
    {depName: 'mujoco', manager: 'pep621', datasource: 'pypi'},
    {depName: 'livingproof', manager: 'pep621', datasource: 'pypi'},
    {depName: 'Living-Proof-Labs-other/tool', sourceUrl: 'https://github.com/Living-Proof-Labs-other/tool'},
    {depName: 'ghcr.io/living-proof-labs-other/tool'},
    {depName: '@living-proof-labs-other/sdk', sourceUrl: 'https://github.com/other/sdk'},
  ]) {
    const rule = await resolved(dep);
    assert.deepEqual(rule.schedule, ['before 6am on monday'], dep.depName);
    assert.equal(rule.prHourlyLimit, 1, dep.depName);
    assert.equal(rule.prConcurrentLimit, 2, dep.depName);
  }
  const earlierMonday = {
    ...preset,
    packageRules: [
      {matchPackageNames: ['Living-Proof-Labs/collaboration-guidelines'], schedule: ['before 6am on monday']},
      ...preset.packageRules,
    ],
  };
  const cleared = await applyPackageRules({...earlierMonday, depName: 'Living-Proof-Labs/collaboration-guidelines', packageName: 'Living-Proof-Labs/collaboration-guidelines'}, 'test');
  assert.deepEqual(cleared.schedule, ['at any time']);
  const restored = await applyPackageRules({
    ...preset,
    packageRules: [
      ...preset.packageRules,
      {matchPackageNames: ['Living-Proof-Labs/collaboration-guidelines'], schedule: ['before 6am on monday']},
    ],
    depName: 'Living-Proof-Labs/collaboration-guidelines',
    packageName: 'Living-Proof-Labs/collaboration-guidelines',
  }, 'test');
  assert.deepEqual(restored.schedule, ['before 6am on monday']);
  counts.clear();
  setCount('HourlyPRs', 5);
  setCount('ConcurrentPRs', 5);
  setCount('Branches', 5);
  setCount('HourlyCommits', 0);
  const branch = (upgrade) => ({upgrades: [upgrade], isVulnerabilityAlert: false});
  assert.equal(calcLimit([guidelines], 'prHourlyLimit'), 0);
  assert.equal(calcLimit([guidelines], 'prConcurrentLimit'), 0);
  assert.equal(calcLimit([guidelines], 'branchConcurrentLimit'), 0);
  const commonPypi = await resolved({depName: 'livingproof-common', manager: 'pep621', datasource: 'pypi'});
  assert.equal(calcLimit([commonPypi], 'prHourlyLimit'), 0);
  assert.equal(calcLimit([commonPypi], 'prConcurrentLimit'), 0);
  const third = await resolved({depName: 'pytest', sourceUrl: 'https://github.com/pytest-dev/pytest'});
  assert.equal(calcLimit([third], 'prHourlyLimit'), 1);
  assert.equal(calcLimit([third], 'prConcurrentLimit'), 2);
  assert.equal(calcLimit([third], 'branchConcurrentLimit'), 2);
  assert.equal(isLimitReached('Branches', branch(guidelines)), false);
  assert.equal(isLimitReached('Branches', branch(third)), true);
  counts.clear();
});

test('requires-python stays a range and other pep621 dependencies keep their declared ranges', async () => {
  const pythonRule = preset.packageRules.find(rule => rule.matchDepTypes?.includes('requires-python'));
  assert.ok(pythonRule, 'requires-python needs a rangeStrategy exception');
  assert.equal(pythonRule.rangeStrategy, 'auto');
  assert.deepEqual(pythonRule.matchManagers, ['pep621']);
  assert.deepEqual(pythonRule.matchDepTypes, ['requires-python']);
  assert.ok(preset.packageRules.indexOf(pythonRule) < preset.packageRules.length - 1);
  assert.equal(preset.packageRules.at(-1).schedule[0], 'at any time');
  assert.equal(preset.packageRules.at(-1).rangeStrategy, undefined);
  const resolved = (dep) => applyPackageRules({...preset, ...dep, packageName: dep.packageName ?? dep.depName}, 'test');
  const python = await resolved({manager: 'pep621', depType: 'requires-python', depName: 'python', currentValue: '>=3.11'});
  assert.equal(python.rangeStrategy, 'auto');
  assert.notEqual(python.rangeStrategy, 'pin');
  assert.deepEqual(python.schedule, ['before 6am on monday']);
  for (const dep of [
    {manager: 'pep621', depType: 'project.dependencies', depName: 'jsonschema', currentValue: '>=4.25.1'},
    {manager: 'pep621', depType: 'dependency-groups', depName: 'pytest', currentValue: '>=8.4.2'},
  ]) {
    const rule = await resolved(dep);
    assert.equal(rule.rangeStrategy, 'update-lockfile', dep.depName);
  }
  // pip-compile is outside this change and keeps the repository default.
  const pipCompile = await resolved({manager: 'pip-compile', depType: 'requires-python', depName: 'python', currentValue: '>=3.11'});
  assert.equal(pipCompile.rangeStrategy, 'pin');
  const internalRuntime = await resolved({
    manager: 'pep621',
    depType: 'requires-python',
    depName: 'python',
    currentValue: '>=3.11',
    sourceUrl: 'https://github.com/Living-Proof-Labs/livingproof-common',
  });
  assert.equal(internalRuntime.rangeStrategy, 'auto');
  assert.deepEqual(internalRuntime.schedule, ['at any time']);
  const internalPackage = await resolved({
    manager: 'pep621',
    depType: 'project.dependencies',
    depName: 'livingproof-common',
    sourceUrl: 'https://github.com/Living-Proof-Labs/livingproof-common',
  });
  assert.equal(internalPackage.rangeStrategy, 'update-lockfile');
  assert.deepEqual(internalPackage.schedule, ['at any time']);
});

test('a pep621 >= floor survives a newer release and the update lands in uv.lock (#212)', async () => {
  // Extract a uv project with Renovate's own pep621 manager, resolve each dependency through
  // the preset and the manager's range-strategy hook, then generate the update Renovate would
  // propose. Under pin the lookup proposes ==<locked> instead and the >= floor is lost.
  const dir = 'pep621-floor';
  mkdirSync(join(work, dir), {recursive: true});
  const pyproject = '[project]\nname = "fixture"\nversion = "0"\nrequires-python = ">=3.12"\ndependencies = ["livingproof-common>=1.0.75"]\n\n[dependency-groups]\ndev = ["pytest>=9.0.3"]\n';
  writeFileSync(join(work, dir, 'pyproject.toml'), pyproject);
  writeFileSync(join(work, dir, 'uv.lock'), [
    'version = 1', 'requires-python = ">=3.12"', '',
    '[[package]]', 'name = "livingproof-common"', 'version = "1.0.75"', 'source = { registry = "https://pypi.org/simple" }', '',
    '[[package]]', 'name = "pytest"', 'version = "9.0.3"', 'source = { registry = "https://pypi.org/simple" }', '',
  ].join('\n'));
  const extracted = await pep621Extract(pyproject, `${dir}/pyproject.toml`, {});
  const deps = extracted.deps.filter(dep => dep.datasource === 'pypi');
  assert.deepEqual(deps.map(dep => [dep.depName, dep.currentValue, dep.lockedVersion]), [
    ['livingproof-common', '>=1.0.75', '1.0.75'],
    ['pytest', '>=9.0.3', '9.0.3'],
  ]);
  const newer = {'livingproof-common': '1.0.79', pytest: '9.1.0'};
  for (const dep of deps) {
    const config = await applyPackageRules({...preset, ...dep, manager: 'pep621', packageName: dep.packageName ?? dep.depName}, 'test');
    const rangeStrategy = resolveRangeStrategy(config);
    assert.notEqual(rangeStrategy, 'pin', `${dep.depName} would be rewritten to ==${dep.lockedVersion}`);
    const update = await generateUpdate(config, dep.currentValue, pep440, rangeStrategy, dep.lockedVersion, 'non-major', {version: newer[dep.depName]}, []);
    assert.equal(update.newValue, dep.currentValue, `${dep.depName} keeps its >= floor`);
    assert.equal(update.newVersion, newer[dep.depName]);
    assert.equal(update.isLockfileUpdate, true, `${dep.depName} moves in uv.lock`);
  }
});

test('npm engines stay a range and other npm dependencies stay pinned', async () => {
  const enginesRule = preset.packageRules.find(rule => rule.matchDepTypes?.includes('engines'));
  assert.ok(enginesRule, 'npm engines need a rangeStrategy exception');
  assert.equal(enginesRule.rangeStrategy, 'auto');
  assert.deepEqual(enginesRule.matchManagers, ['npm']);
  assert.deepEqual(enginesRule.matchDepTypes, ['engines']);
  assert.ok(preset.packageRules.indexOf(enginesRule) < preset.packageRules.length - 1);
  assert.equal(preset.packageRules.at(-1).rangeStrategy, undefined);
  const resolved = (dep) => applyPackageRules({...preset, ...dep, packageName: dep.packageName ?? dep.depName}, 'test');
  for (const file of ['package.json', 'package-lock.json']) cpSync(file, join(work, file));
  const result = await npmExtract(read('package.json'), 'package.json', {});
  const engine = result.deps.find(dep => dep.depName === 'node');
  assert.equal(engine.depType, 'engines');
  assert.equal(engine.datasource, 'node-version');
  const node = await resolved({manager: 'npm', depType: engine.depType, depName: engine.depName, currentValue: '>=24.10.0'});
  assert.equal(node.rangeStrategy, 'auto');
  assert.notEqual(node.rangeStrategy, 'pin');
  assert.deepEqual(node.schedule, ['before 6am on monday']);
  for (const dep of result.deps.filter(dep => dep.depType !== 'engines')) {
    const rule = await resolved({manager: 'npm', depType: dep.depType, depName: dep.depName, currentValue: dep.currentValue});
    assert.equal(rule.rangeStrategy, 'pin', `${dep.depType}:${dep.depName}`);
  }
  const internalRuntime = await resolved({
    manager: 'npm',
    depType: 'engines',
    depName: 'node',
    currentValue: '>=24.10.0',
    sourceUrl: 'https://github.com/Living-Proof-Labs/livingproof-common',
  });
  assert.equal(internalRuntime.rangeStrategy, 'auto');
  assert.deepEqual(internalRuntime.schedule, ['at any time']);
  const internalPackage = await resolved({
    manager: 'npm',
    depType: 'dependencies',
    depName: 'livingproof-common',
    sourceUrl: 'https://github.com/Living-Proof-Labs/livingproof-common',
  });
  assert.equal(internalPackage.rangeStrategy, 'pin');
  assert.deepEqual(internalPackage.schedule, ['at any time']);
});

test('replacement preserves blob-like segments in paths and fragments', async () => {
  for (const suffix of ['/docs/blob/v1.2.3/guide.md', '/AGENTS.md#example/blob/v1.2.3']) {
    const input = `<!-- renovate: guidelines -->\n[Guide v4.1.0](https://github.com/Living-Proof-Labs/collaboration-guidelines/blob/v4.1.0${suffix})\n`;
    assert.equal(await update(input, 'AGENTS.md', markdown), input.replaceAll('v4.1.0', 'v4.2.2'));
  }
});

test('native workflow replacement uses the same proposed release as documentation and Task', async () => {
  const input = 'jobs:\n  release:\n    uses: Living-Proof-Labs/collaboration-guidelines/.github/workflows/semantic-release.yml@v4.1.0\n';
  const file = '.github/workflows/release.yml';
  const result = await actionsExtract(input, file, {});
  const output = await doAutoReplace({...result.deps[0], manager: 'github-actions', packageFile:file, depIndex:0, newValue:'v4.2.2', autoReplaceGlobalMatch:true}, input, false);
  assert.equal(output, input.replace('v4.1.0', 'v4.2.2'));
});

});

// Run the updater's negative contracts in the same pinned runtime and JUnit report.
describe('Renovate docs brand updates', () => {
test('real brand extraction and replacement feeds verified atomic lock regeneration', async () => {
  const manager = preset.customManagers.find(m => m.depTypeTemplate === 'docs-brand');
  const input = JSON.stringify(brandPrevious,null,2)+'\n';
  const extracted = regexExtract(input,'docs-brand.lock.json',manager);
  assert.equal(extracted.deps.length,1);
  const dep = extracted.deps[0];
  assert.equal(dep.currentValue,'v1.0.0');
  assert.equal(dep.datasource,'github-releases');
  const rule = await applyPackageRules({...preset,...dep,packageName:dep.depName},'test');
  assert.equal(rule.enabled,false);
  assert.equal(rule.automerge,false);
  assert.equal(rule.platformAutomerge,false);
  const majorHeld = await applyPackageRules({...preset,...dep,packageName:dep.depName,updateType:'major'},'test');
  assert.equal(majorHeld.enabled,false);
  assert.equal(majorHeld.automerge,false);
  assert.equal(majorHeld.platformAutomerge,false);
  assert.notEqual(majorHeld.ignoreTests,true);
  const output = await doAutoReplace({...manager,...dep,manager:'regex',packageFile:'docs-brand.lock.json',depIndex:0,newValue:'v1.1.0',autoReplaceGlobalMatch:true},input,false);
  assert.equal(output,input.replace('v1.0.0','v1.1.0'));
  assert.throws(()=>brandVerify(JSON.parse(output),brandGet), /provenance/);
  const complete = brandUpgrade(brandPrevious,JSON.parse(output),brandGet);
  assert.deepEqual(brandVerify(complete,brandGet),complete);
  assert.equal(complete.commit,'b'.repeat(40));
  assert.notEqual(complete.sha256,brandPrevious.sha256);
  const optIn = JSON.parse(read('renovate-docs-brand.json'));
  const enabled = await applyPackageRules({...preset,...dep,packageName:dep.depName,packageRules:[...preset.packageRules,...optIn.packageRules]},'test');
  assert.equal(enabled.enabled,true);
  assert.equal(enabled.automerge,false);
  const majorEnabled = await applyPackageRules({...preset,...dep,packageName:dep.depName,updateType:'major',packageRules:[...preset.packageRules,...optIn.packageRules]},'test');
  assert.equal(majorEnabled.enabled,true);
  assert.equal(majorEnabled.automerge,false);
  assert.equal(majorEnabled.platformAutomerge,false);
  assert.notEqual(majorEnabled.ignoreTests,true);
  assert.equal(enabled.postUpgradeTasks.executionMode,'branch');
  assert.deepEqual(enabled.postUpgradeTasks.fileFilters,['docs-brand.lock.json']);
  assert.deepEqual(enabled.postUpgradeTasks.commands,['node /opt/docs-brand/lock.mjs --update']);
  for (const version of ['main','v1','v1.0.0-rc.1']) assert.equal(regexExtract(input.replace('v1.0.0',version),'docs-brand.lock.json',manager),null);
  assert.equal(regexExtract(input.replace('Living-Proof-Labs','foreign'),'docs-brand.lock.json',manager),null);
  assert.equal(manager.managerFilePatterns[0],'/^docs-brand\\.lock\\.json$/');
});

test('pinned post-upgrade executor collects the complete lock and reports denied commands', async () => {
  const dir = mkdtempSync(join(tmpdir(),'brand-hook-'));
  const git = args => execFileSync('git',args,{cwd:dir,stdio:'pipe'});
  git(['init']);
  writeFileSync(join(dir,'docs-brand.lock.json'),JSON.stringify(brandPrevious));
  git(['add','.']);
  git(['-c','user.name=Fixture','-c','user.email=fixture@example.invalid','commit','-m','baseline']);
  // Exercise the real executor offline. Only transport is substituted; production
  // main still reads HEAD, validates provenance, and atomically writes the lock.
  const wrapper = join(dir,'fixture-helper.mjs');
  writeFileSync(wrapper,`import {main} from '/repo/tools/docs-brand/lock.mjs';
const old=${JSON.stringify(brandPrevious)};
const get=url=>url.includes('/releases/tags/') ? JSON.stringify({tag_name:url.split('/').at(-1),draft:false,prerelease:false}) : url.includes('/commits/') ? JSON.stringify({sha:url.endsWith('v1.0.0')?old.commit:'b'.repeat(40)}) : Buffer.from('body { color: teal; }\\n');
main(['--update'],get);`);
  const command = `node ${wrapper}`;
  // The real executor must forward only the trusted read-only helper token.
  writeFileSync(wrapper, `if (process.env.GITHUB_TOKEN !== 'fixture-read-only') throw Error('missing helper token'); if (process.env.RENOVATE_TOKEN) throw Error('writer token exposed');\n` + readFileSync(wrapper, 'utf8'));
  const checkout = mkdtempSync(join(tmpdir(),'brand-checkout-'));
  GlobalConfig.set({localDir:checkout,cacheDir:join(dir,'cache'),allowedCommands:[],binarySource:'global',allowShellExecutorForPostUpgradeCommands:false});
  await initRepo({url:dir});
  await getRepoStatus();
  const postUpgradeTasks = {...JSON.parse(read('renovate-docs-brand.json')).packageRules[0].postUpgradeTasks,commands:[command]};
  const proposed=JSON.stringify({...brandPrevious,version:'v1.1.0'});
  const config={updatedPackageFiles:[{type:'addition',path:'docs-brand.lock.json',contents:proposed}],updatedArtifacts:[]};
  const upgrade={depName:'Living-Proof-Labs/collaboration-guidelines',packageFile:'docs-brand.lock.json',postUpgradeTasks};
  try {
    const denied = await postUpgradeCommandsExecutor([upgrade],config);
    assert.match(denied.artifactErrors[0].stderr,/allowed list/);
    assert.equal(JSON.parse(read(join(checkout,'docs-brand.lock.json'))).commit,brandPrevious.commit);
    GlobalConfig.set({localDir:checkout,cacheDir:join(dir,'cache'),binarySource:'global',allowShellExecutorForPostUpgradeCommands:false,customEnvVariables:{GITHUB_TOKEN:'fixture-read-only'},allowedCommands:[`^node ${wrapper.replaceAll('.','\\.')}$`]});
    const savedWriter = process.env.RENOVATE_TOKEN;
    const savedCustomEnv = getCustomEnv();
    let success;
    try {
      process.env.RENOVATE_TOKEN = 'fixture-writer-token-must-not-leak';
      // Production CLI initializes this from trusted customEnvVariables.
      setCustomEnv({GITHUB_TOKEN: 'fixture-read-only'});
      success = await postUpgradeCommandsExecutor([upgrade],config);
    } finally {
      setCustomEnv(savedCustomEnv);
      if (savedWriter === undefined) delete process.env.RENOVATE_TOKEN;
      else process.env.RENOVATE_TOKEN = savedWriter;
    }
    assert.deepEqual(success.artifactErrors,[]);
    assert.deepEqual(success.updatedArtifacts.map(x=>x.path),['docs-brand.lock.json']);
    assert.equal(JSON.parse(success.updatedArtifacts[0].contents).commit,'b'.repeat(40));
  } finally { GlobalConfig.set({localDir:work,cacheDir:join(work,'cache')}); }
});

});

import {createRequire} from 'node:module';
import {mergeRenovateConfig} from '/usr/local/renovate/dist/workers/repository/init/merge.js';
const require = createRequire(import.meta.url);
describe('Customer-controlled brand runner', () => {
  test('production config merge ignores hostile settings; local CLI extracts only the brand lock', async () => {
    const dir = mkdtempSync(join(tmpdir(),'brand-runner-'));
    writeFileSync(join(dir,'docs-brand.lock.json'),JSON.stringify(brandPrevious));
    writeFileSync(join(dir,'package.json'),JSON.stringify({dependencies:{lodash:'1.0.0'}}));
    writeFileSync(join(dir,'renovate.json'),JSON.stringify({
      enabledManagers:['npm'],automerge:true,platformAutomerge:true,
      extends:['github>untrusted/config'],
      postUpgradeTasks:{commands:['touch /tmp/brand-untrusted-command'],fileFilters:['**/*']},
    }));
    const oldTarget = process.env.DOCS_BRAND_REPOSITORY;
    process.env.DOCS_BRAND_REPOSITORY='Living-Proof-Labs/fixture';
    const policy = require('../docs-brand/runner.cjs');
    if (oldTarget === undefined) delete process.env.DOCS_BRAND_REPOSITORY; else process.env.DOCS_BRAND_REPOSITORY=oldTarget;
    GlobalConfig.set({...policy,localDir:dir});
    try {
      const merged = await mergeRenovateConfig({...policy,repository:'Living-Proof-Labs/fixture'});
      assert.deepEqual(merged.enabledManagers,['custom.regex']);
      assert.equal(merged.automerge,false);
      assert.equal(merged.platformAutomerge,false);
      assert.equal(merged.extends,undefined);
      assert.equal(merged.postUpgradeTasks,undefined);
    } finally {GlobalConfig.set({localDir:work,cacheDir:join(work,'cache')});}
    // platform=local forcibly sets requireConfig=optional in 44.181.7. Verify
    // production merging above, then exercise CLI extraction with empty repo config.
    writeFileSync(join(dir,'renovate.json'),'{}');
    const log = join(dir,'extraction.jsonl');
    const localConfig = join(dir,'runner-fixture.cjs');
    // Local platform has no repository list; production policy is otherwise intact.
    writeFileSync(localConfig,"module.exports={...require('/repo/tools/docs-brand/runner.cjs'),repositories:[]};\n");
    let output;
    try { output = execFileSync('renovate',['--platform=local','--dry-run=extract'], {
      cwd:dir,
      env:{...process.env,RENOVATE_CONFIG_FILE:localConfig,DOCS_BRAND_REPOSITORY:'Living-Proof-Labs/fixture',LOG_LEVEL:'debug',LOG_FORMAT:'json'},
      stdio:'pipe',maxBuffer:4*1024*1024,
    }); } catch(error) {
      writeFileSync('/reports/brand-runner-extract.jsonl',error.stdout ?? '');
      throw error;
    }
    writeFileSync(log,output);
    writeFileSync('/reports/brand-runner-extract.jsonl',output);
    const entries = read(log).trim().split('\n').map(line=>JSON.parse(line));
    const extracted = entries.find(entry=>entry.packageFiles);
    assert.ok(extracted,'CLI reports actual extracted package files');
    assert.deepEqual(Object.keys(extracted.packageFiles),['regex']);
    const files = extracted.packageFiles.regex;
    assert.equal(files.length,1);
    assert.equal(files[0].packageFile,'docs-brand.lock.json');
    assert.equal(files[0].deps[0].currentValue,'v1.0.0');
    assert.equal(read(log).includes('untrusted/config'),false);
  });
  test('runner rejects foreign and injected repository targets before starting', () => {
    for (const repository of ['other/repo','Living-Proof-Labs/repo;echo bad','Living-Proof-Labs/repo/extra','']) {
      assert.throws(()=>execFileSync('node',['-e',"require('./tools/docs-brand/runner.cjs')"],{
        env:{...process.env,DOCS_BRAND_REPOSITORY:repository},stdio:'pipe',
      }));
    }
  });
});
