// SPDX-License-Identifier: Apache-2.0
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import { GlobalConfig } from '/usr/local/renovate/dist/config/global.js';
import { getConfig } from '/usr/local/renovate/dist/config/defaults.js';
import { resolveConfigPresets } from '/usr/local/renovate/dist/config/presets/index.js';
import { mergeChildConfig } from '/usr/local/renovate/dist/config/utils.js';
import { validateConfig } from '/usr/local/renovate/dist/config/validation.js';
import { init } from '/usr/local/renovate/dist/logger/index.js';
import { extractPackageFile } from '/usr/local/renovate/dist/modules/manager/renovate-config/extract.js';
import { extractPackageFile as extractCompose } from '/usr/local/renovate/dist/modules/manager/docker-compose/extract.js';
import { GithubHttp } from '/usr/local/renovate/dist/util/http/github.js';
import { applyPackageRules } from '/usr/local/renovate/dist/util/package-rules/index.js';
import { doAutoReplace } from '/usr/local/renovate/dist/workers/repository/update/branch/auto-replace.js';
import { isScheduledNow } from '/usr/local/renovate/dist/workers/repository/update/branch/schedule.js';
import { branchifyUpgrades } from '/usr/local/renovate/dist/workers/repository/updates/branchify.js';

await init();

const publisher = 'Living-Proof-Labs/collaboration-guidelines';
const tag = 'v9.0.0'; // Synthetic published ref, used only by the read-only HTTP fixture.
const component = 'renovate/living-proof-labs-internal';
const ref = (level) => `github>${publisher}:renovate-batching/${level}#${tag}`;
const files = ['renovate-preset.json', 'renovate-batching.json', 'renovate-internal-batch.json'];
const windows = { roots: [0, 12], consumers: [2, 14], image: [4, 16], leaves: [6, 18] };
const base = JSON.parse(readFileSync(files[0], 'utf8'));
const common = { manager: 'pep621', datasource: 'pypi', depType: 'project.dependencies', packageName: 'livingproof-common', updateType: 'patch' };
const image = { manager: 'dockerfile', datasource: 'docker', depType: 'final', packageName: 'ghcr.io/living-proof-labs/livingproof/dev', updateType: 'minor' };
const tooling = { manager: 'npm', datasource: 'npm', depType: 'devDependencies', packageName: '@living-proof-labs/tooling', updateType: 'major' };
const guidance = { manager: 'github-actions', datasource: 'github-tags', depType: 'action', packageName: publisher, updateType: 'major' };
const thirdParty = { ...common, packageName: 'numpy' };
const apply = (config, dep) => applyPackageRules({ ...config, ...dep, depName: dep.depName ?? dep.packageName }, 'batching policy');

function mockRead(t) {
  t.mock.method(GithubHttp.prototype, 'getJsonUnchecked', async (path, {baseUrl}) => {
    const file = files.find(name => path === `repos/${publisher}/contents/${name}?ref=${tag}`);
    assert.equal(baseUrl, 'https://api.github.com/');
    assert.ok(file, `unexpected preset read: ${path}`);
    return { body: { content: readFileSync(file).toString('base64') } };
  });
}

async function load(level, local = {}) {
  const { config, visitedPresets } = await resolveConfigPresets({ extends: [ref(level)], ...local });
  assert.ok(visitedPresets.merged.includes(`github>${publisher}//renovate-preset#${tag}`));
  assert.ok(visitedPresets.merged.some(value => value.startsWith(`github>${publisher}//renovate-internal-batch#${tag}(`)));
  const { errors, warnings } = await validateConfig('repo', config, true);
  assert.deepEqual([...errors, ...warnings], []);
  return mergeChildConfig(getConfig(), config);
}

// The Java JUnit consumer ingests test cases inside a named suite.
describe('Internal dependency batching', () => {
test('all batching levels resolve from one exact ref and keep external schedules and managers', async (t) => {
  mockRead(t);
  t.mock.timers.enable({ apis: ['Date'], now: Date.UTC(2026, 11, 7) }); // Monday UTC

  for (const [level, starts] of Object.entries(windows)) {
    const config = await load(level);
    assert.deepEqual(config.enabledManagers, base.enabledManagers);
    assert.equal(config.rangeStrategy, 'pin');
    const internal = await apply(config, common);
    assert.equal(internal.rangeStrategy, 'update-lockfile');
    assert.equal(internal.updateNotScheduled, false);
    const python = await apply(config, {...common, depType: 'requires-python', packageName: 'python'});
    assert.equal(python.rangeStrategy, 'auto');
    const external = await apply(config, thirdParty);
    assert.deepEqual(external.schedule, ['before 6am on monday']);
    assert.equal(external.timezone, 'Etc/UTC');
    assert.equal(external.updateNotScheduled, true);
    assert.equal(external.groupName, null);
    assert.equal(external.prConcurrentLimit, 2);
    assert.equal(external.prHourlyLimit, 1);

    // Half-hour checks for the whole week include both window boundaries and weekends.
    for (let offset = 0; offset < 7 * 24; offset += 1) {
      t.mock.timers.setTime(Date.UTC(2026, 11, 7, offset, 30));
      const utcHour = offset % 24;
      const expected = starts.some(start => (utcHour - start + 24) % 24 < 4);
      assert.equal(isScheduledNow(internal), expected, `${level}, UTC hour ${utcHour}`);
      assert.equal(isScheduledNow(external), offset < 6, `external Monday at UTC offset ${offset}`);
    }
  }
});

test('routine PyPI, image, tooling and guidance yield one stable branch even when alone', async (t) => {
  mockRead(t);
  const config = await load('consumers', {
    enabledManagers: [...base.enabledManagers, 'pep621'],
    semanticCommits: 'enabled',
  });
  assert.deepEqual(config.enabledManagers, [...base.enabledManagers, 'pep621']);
  const updates = (...dependencies) => Object.fromEntries(dependencies.map((dep) => [
    dep.manager,
    [{ packageFile: `${dep.manager}.fixture`, deps: [{
      ...dep, depName: dep.depName ?? dep.packageName, currentValue: dep.currentValue ?? '1.0.0',
      updates: [{updateType: dep.updateType, newValue: '2.0.0', newVersion: '2.0.0'}],
    }] }],
  ]));
  const configText = JSON.stringify({extends: [ref('consumers')]});
  const guidancePreset = extractPackageFile(configText, 'renovate.json');
  assert.equal(guidancePreset.deps[0].depName, publisher);
  assert.equal(guidancePreset.deps[0].currentValue, tag);
  const compose = extractCompose(
    'services:\n  tools:\n    image: ghcr.io/living-proof-labs/livingproof:1.0.0\n',
    'compose.yml',
    { registryAliases: {} },
  );
  const extracted = [
    {...guidancePreset.deps[0], manager: 'renovate-config', updateType: 'major'},
    {...compose.deps[0], manager: 'docker-compose', updateType: 'major'},
  ].map(dep => ({
    ...dep,
    // Renovate's extract/manager-files normalizes packageName before applying rules.
    packageName: dep.packageName ?? dep.depName,
  }));
  for (const dep of extracted) {
    assert.equal(dep.depType, undefined);
    assert.equal(dep.depTypes, undefined);
    assert.equal((await apply(config, dep)).groupSlug, 'living-proof-labs-internal');
  }
  for (const dependencies of [[common], [common, image, tooling, guidance, ...extracted]]) {
    const { branches } = await branchifyUpgrades({ ...config, errors: [], warnings: [] }, updates(...dependencies));
    assert.equal(branches.length, 1);
    assert.equal(branches[0].branchName, component);
    assert.equal(branches[0].upgrades.length, dependencies.length);
    assert.equal(branches[0].automerge, true);
    assert.equal(branches[0].platformAutomerge, true);
    assert.equal(branches[0].ignoreTests, false);
    assert.equal(branches[0].rebaseWhen, 'conflicted');
    assert.equal(branches[0].updateNotScheduled, false);
  }
  const localDir = mkdtempSync(join(tmpdir(), 'renovate-batch-config-'));
  t.after(() => rmSync(localDir, {recursive: true, force: true}));
  GlobalConfig.set({localDir});
  const updated = await doAutoReplace({
    ...guidancePreset.deps[0], manager: 'renovate-config', packageFile: 'renovate.json',
    depIndex: 0, newValue: 'v9.0.1', autoReplaceGlobalMatch: true,
  }, configText, false);
  assert.deepEqual(JSON.parse(updated).extends, [ref('consumers').replace(tag, 'v9.0.1')]);
  const namedOnlyBySource = {...thirdParty, sourceUrl: 'https://github.com/Living-Proof-Labs/tool'};
  assert.equal((await apply(config, namedOnlyBySource)).groupSlug, 'living-proof-labs-internal');
  const outsideOrg = {...thirdParty, sourceUrl: 'https://github.com/Living-Proof-Labs-other/tool'};
  assert.equal((await apply(config, outsideOrg)).groupSlug, null);
  const cli = await apply(config, {...common, packageName: 'livingproof'});
  assert.equal(cli.groupSlug, 'living-proof-labs-internal');
  assert.equal(cli.prHourlyLimit, 0);
  assert.equal((await apply(config, {...tooling, packageName: 'livingproof'})).groupSlug, null);
  const brand = await apply(config, {...guidance, manager: 'regex', depType: 'docs-brand'});
  assert.equal(brand.enabled, false);
  assert.notEqual(brand.groupSlug, 'living-proof-labs-internal');
  const brandByList = await apply(config, {...guidance, manager: 'regex', depType: undefined, depTypes: ['docs-brand']});
  assert.notEqual(brandByList.groupSlug, 'living-proof-labs-internal');
});

test('alert updates bypass the routine schedule and group, with native PR protections intact', async (t) => {
  mockRead(t);
  t.mock.timers.enable({ apis: ['Date'], now: Date.UTC(2026, 11, 8, 8) }); // Outside consumers' windows.
  const config = await load('consumers', { semanticCommits: 'enabled' });
  assert.equal(isScheduledNow(await apply(config, common)), false);
  const { branches } = await branchifyUpgrades({ ...config, errors: [], warnings: [] }, {
    pep621: [{packageFile: 'pyproject.toml', deps: [{
      ...common, depName: common.packageName, currentValue: '1.0.0',
      updates: [{
        updateType: 'patch', newValue: '1.0.1', newVersion: '1.0.1', isVulnerabilityAlert: true,
        // Renovate's alert resolver attaches its default vulnerabilityAlerts as force.
        force: config.vulnerabilityAlerts,
      }],
    }]}],
  });
  assert.equal(branches.length, 1);
  assert.notEqual(branches[0].branchName, component);
  assert.match(branches[0].branchName, /-vulnerability$/);
  assert.ok(!branches[0].groupName);
  assert.equal(branches[0].prCreation, 'immediate');
  assert.equal(branches[0].ignoreTests, false);
  assert.equal(branches[0].updateNotScheduled, true);
  assert.equal(isScheduledNow(branches[0]), true);
});

test('the organization root batches other dependencies but disables its own preset bump', async (t) => {
  mockRead(t);
  const local = JSON.parse(readFileSync('renovate.json', 'utf8'));
  const config = await load('roots', { packageRules: local.packageRules });
  const own = await apply(config, { ...guidance, manager: 'renovate-config', packageFile: 'renovate.json' });
  assert.equal(own.enabled, false);

  const routine = await apply(config, common);
  assert.deepEqual(routine.schedule, ['* 0-3 * * *', '* 12-15 * * *']);
  assert.equal(routine.groupSlug, 'living-proof-labs-internal');
  assert.equal(routine.automerge, true);
});

test('base-only stays immediate and a later local rule defeats batching until removed', async (t) => {
  mockRead(t);
  // Only the deliberate bare PyPI project addition differs from the base's publisher classifier.
  const batch = JSON.parse(readFileSync(files[2], 'utf8')).packageRules[0];
  assert.deepEqual(batch.matchJsonata.slice(0, -1), base.packageRules.at(-1).matchJsonata.map(
    expr => `$not(isVulnerabilityAlert = true or "docs-brand" in depTypes or depType = "docs-brand") and (${expr})`,
  ));
  const immediate = await apply(mergeChildConfig(getConfig(), base), common);
  assert.deepEqual(immediate.schedule, ['at any time']);
  assert.equal(immediate.updateNotScheduled, true);
  assert.equal(immediate.groupSlug, null);
  const localImmediate = {
    matchManagers: ['pep621'], matchDatasources: ['pypi'], matchPackageNames: ['/^livingproof-/'],
    schedule: ['at any time'], prHourlyLimit: 0, prConcurrentLimit: 0,
  };
  const before = await apply(await load('consumers', { packageRules: [localImmediate] }), common);
  assert.deepEqual(before.schedule, ['at any time']);
  const after = await apply(await load('consumers'), common);
  assert.notDeepEqual(after.schedule, before.schedule);
});
});
