// SPDX-License-Identifier: Apache-2.0
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync, mkdirSync, copyFileSync, realpathSync, rmSync, symlinkSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { spawnSync, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createRequire } from 'node:module';

const root = fileURLToPath(new URL('..', import.meta.url));
const { parse } = createRequire(new URL('../package.json', import.meta.url))('yaml');
const read = path => readFileSync(join(root, path), 'utf8');
const wf = name => parse(read(`.github/workflows/${name}.yml`));
const expectedScopes = { contents: 'read', actions: 'read', pages: 'write', 'id-token': 'write' };
const workflows = ['manual', 'manual-build', 'deploy-manual', 'release'];
const candidateWorkflowUse = /^Living-Proof-Labs\/release-action\/\.github\/workflows\/semantic-release-candidate\.yml@v(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)$/;

test('manual candidate accepts stable SemVer pins without padded components', () => {
  const uses = tag => `Living-Proof-Labs/release-action/.github/workflows/semantic-release-candidate.yml@${tag}`;
  for (const valid of ['v0.0.0', 'v1.2.3', 'v12.34.56']) {
    assert.match(uses(valid), candidateWorkflowUse);
  }
  for (const invalid of ['v01.2.3', 'v1.02.3', 'v1.2.03']) {
    assert.doesNotMatch(uses(invalid), candidateWorkflowUse);
  }
});

test('release is the first job after verify and release-boundary and every other job needs it', () => {
  const jobs = wf('release').jobs;
  const needs = job => [jobs[job].needs ?? []].flat();
  assert.deepEqual(needs('verify'), []);
  assert.deepEqual(needs('release-boundary'), []);
  assert.deepEqual(needs('release'), ['verify', 'release-boundary']);
  for (const job of Object.keys(jobs).filter(j => !['verify', 'release-boundary', 'release'].includes(j))) {
    assert.ok(needs(job).includes('release'), `${job} must need release`);
  }
});

test('normal push releases first and builds and deploys the manual from release outputs', () => {
  const r = wf('release').jobs;
  assert.equal(r.version, undefined);
  assert.deepEqual(r.release.needs, ['verify', 'release-boundary']);
  assert.equal(r.release.with['expected-version'], undefined);
  assert.equal(r.release.with['expected-commit'], undefined);
  assert.match(r.release.if, /vars\.RELEASES_ENABLED != 'false'/);
  assert.match(r.release.if, /needs\.release-boundary\.outputs\.release-needed == 'true'/);
  assert.equal(r.manual.needs, 'release');
  assert.match(r.manual.if, /needs\.release\.outputs\.draft-created == 'true'/);
  assert.equal(r.manual.with.version, '${{ needs.release.outputs.version }}');
  assert.equal(r.manual.with.commit, '${{ needs.release.outputs.commit }}');
  assert.deepEqual(r['deploy-manual'].needs, ['release', 'publish-tooling', 'manual']);
  assert.match(r['deploy-manual'].if, /github.event_name == 'push'/);
  assert.match(r['deploy-manual'].if, /needs\.publish-tooling\.result == 'success'/);
  assert.match(r['deploy-manual'].if, /needs\.manual\.outputs\.artifact-id != ''/);
  assert.equal(r['deploy-manual'].with.artifact_id, '${{ needs.manual.outputs.artifact-id }}');
  const build = wf('manual-build').jobs.build;
  assert.deepEqual(build.permissions, { contents: 'read' });
  assert.deepEqual(build.steps.map(step => step.run).filter(run => run?.includes('task manual:')), ['task manual:verify']);
  const theme = build.steps.findIndex(step => step.id === 'brand');
  const render = build.steps.findIndex(step => step.run === 'task manual:verify');
  assert.ok(theme >= 0 && theme < render);
  assert.match(build.steps[theme].uses,
    /^Living-Proof-Labs\/living-proof-labs\.github\.io@[0-9a-f]{40}$/);
  assert.equal(build.steps[render].env.MANUAL_BRAND_STAGED, '${{ steps.brand.outputs.brand-css }}');
});

test('tooling recovery stays in release.yml and only the docs workflow exposes exact Pages replay', () => {
  const release = wf('release');
  assert.equal(release.on.workflow_dispatch, null);
  const manual = wf('manual');
  assert.equal(manual.on.push, undefined);
  assert.deepEqual(manual.on.pull_request, { types: ['opened', 'synchronize', 'reopened', 'edited', 'closed'] });
  assert.equal(manual.on.workflow_dispatch.inputs.replay_tag.required, true);
  const [candidate, ...localWorkflows] = Object.values(manual.jobs).map(job => job.uses);
  assert.match(candidate, candidateWorkflowUse);
  assert.deepEqual(localWorkflows, [
    './.github/workflows/manual-build.yml',
    './.github/workflows/deploy-manual.yml',
  ]);
  assert.match(release.jobs.release.if, /needs\.verify\.result == 'success'/);
  assert.match(manual.jobs['deploy-manual'].if, /github.event_name == 'workflow_dispatch'/);
  assert.match(manual.jobs['deploy-manual'].if, /github.ref == 'refs\/heads\/main'/);
  assert.match(manual.jobs['deploy-manual'].if, /inputs.replay_tag == format\('v\{0\}', needs.version.outputs.semver-version\)/);
  for (const [name, job] of Object.entries(manual.jobs)) {
    assert.deepEqual(job.permissions, name === 'deploy-manual' ? expectedScopes : { contents: 'read' });
  }
  for (const name of workflows) assert.doesNotMatch(read(`.github/workflows/${name}.yml`), /actions: write|secrets: inherit/);
  const deploy = wf('deploy-manual').jobs.deploy;
  assert.deepEqual(deploy.permissions, expectedScopes);
  assert.equal(deploy.environment.name, 'github-pages');
  assert.match(deploy.steps.at(-2).run, /git\/ref\/heads\/main/);
  assert.match(deploy.steps.at(-1).uses, /^actions\/deploy-pages@/);
});

const command = (cwd, name, args) => execFileSync(name, args, { cwd, encoding: 'utf8' }).trim();

test('host passes the planned identity and branded bytes into one offline, credential-free manual container', () => {
  const sandbox = mkdtempSync(join(tmpdir(), 'guidelines-manual-docker-'));
  try {
    mkdirSync(join(sandbox, 'tools/manual'), { recursive: true });
    copyFileSync(join(root, 'tools/manual/container.sh'), join(sandbox, 'tools/manual/container.sh'));
    command(sandbox, 'git', ['init', '-q']);
    command(sandbox, 'git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', 'commit', '--allow-empty', '-m', 'fixture']);
    const bin = join(sandbox, 'bin');
    mkdirSync(bin);
    writeFileSync(join(bin, 'docker'), '#!/bin/sh\nprintf "%s\\n" "$*" >> "$LOG"\n[ "$1" != create ] || printf "%s\\n" fixture\n', { mode: 0o755 });
    const log = join(sandbox, 'test.log');
    const css = '/* staged docs theme fixture */\n';
    const staged = join(realpathSync(sandbox), 'brand.css');
    writeFileSync(staged, css);
    const result = spawnSync('bash', ['tools/manual/container.sh', 'verify'], { cwd: sandbox, env: {
      PATH: `${bin}:${process.env.PATH}`, LOG: log, GITHUB_RUN_ID: '901', GITHUB_RUN_ATTEMPT: '2', MANUAL_VERSION: '9.9.3-pr.132.15.2',
      MANUAL_BRAND_STAGED: staged, GH_TOKEN: 'not-forwarded', GITHUB_TOKEN: 'not-forwarded',
    }, encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr);
    const commands = readFileSync(log, 'utf8').split('\n');
    const builds = commands.filter(line => line.startsWith('build '));
    assert.equal(builds.length, 1);
    assert.match(builds[0], /--build-arg PREPARE_MANUAL_BRAND=false /);
    const creates = commands.filter(line => line.startsWith('create '));
    assert.equal(creates.length, 1);
    const [create] = creates;
    assert.match(create, /(?:^| )--network none(?: |$)/);
    assert.ok(create.includes(`--mount type=bind,src=${realpathSync(staged)},dst=/tmp/manual-brand.css,readonly `));
    assert.match(create, /-e MANUAL_BRAND_PATH=\/tmp\/manual-brand\.css /);
    assert.doesNotMatch(create, /MANUAL_BRAND_SHA256/);
    assert.match(create, /-e GITHUB_RUN_ID=901 -e GITHUB_RUN_ATTEMPT=2 -e MANUAL_VERSION=9\.9\.3-pr\.132\.15\.2 /);
    assert.doesNotMatch(create, /GH_TOKEN|GITHUB_TOKEN|not-forwarded/);

    writeFileSync(log, '');
    const local = spawnSync('bash', ['tools/manual/container.sh', 'verify'], {
      cwd: sandbox,
      env: { PATH: `${bin}:${process.env.PATH}`, LOG: log },
      encoding: 'utf8',
    });
    assert.equal(local.status, 0, local.stderr);
    const localCommands = readFileSync(log, 'utf8').split('\n');
    const localBuilds = localCommands.filter(line => line.startsWith('build '));
    assert.equal(localBuilds.length, 1);
    assert.match(localBuilds[0], /--build-arg PREPARE_MANUAL_BRAND=true /);
    const localCreates = localCommands.filter(line => line.startsWith('create '));
    assert.equal(localCreates.length, 1);
    assert.match(localCreates[0], /(?:^| )--network none(?: |$)/);
    assert.doesNotMatch(localCreates[0], /--mount|MANUAL_BRAND_PATH/);
  } finally {
    rmSync(sandbox, { recursive: true, force: true });
  }
});

test('offline renderer captures the staged stylesheet digest before build and tests', () => {
  const sandbox = mkdtempSync(join(tmpdir(), 'guidelines-manual-digest-'));
  try {
    const digest = createHash('sha256').update('/* fixture */\n').digest('hex');
    const bin = join(sandbox, 'bin');
    mkdirSync(bin);
    writeFileSync(join(bin, 'python'), [
      '#!/bin/sh',
      'case "$*" in',
      '  "tools/manual/brand.py --digest") printf "%s\\n" "$FIXTURE_DIGEST" ;;',
      '  "tools/manual/build.py" | "-m pytest "*)',
      '    [ "$MANUAL_BRAND_SHA256" = "$FIXTURE_DIGEST" ] || exit 19 ;;',
      '  *) exit 20 ;;',
      'esac',
      '',
    ].join('\n'), { mode: 0o755 });
    const result = spawnSync('bash', [join(root, 'tools/manual/verify.sh')], {
      cwd: sandbox,
      env: { PATH: `${bin}:${process.env.PATH}`, FIXTURE_DIGEST: digest },
      encoding: 'utf8',
    });
    assert.equal(result.status, 0, result.stderr);
  } finally {
    rmSync(sandbox, { recursive: true, force: true });
  }
});

const assetNames = ['tooling-index.json', 'tooling-image.json'];
const goodRelease = {
  tag_name: 'v9.9.3', draft: false, prerelease: false, immutable: true, published_at: 'fixture',
  assets: assetNames.map(name => ({ name, state: 'uploaded' })),
};

test('production shell gate requires exact verified tag and existing tooling release without writing', () => {
  const sandbox = mkdtempSync(join(tmpdir(), 'guidelines-manual-release-'));
  try {
    const git = (...args) => command(sandbox, 'git', args);
    git('init', '-q');
    const commit = () => git('-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', 'commit', '--allow-empty', '-m', 'fixture');
    commit();
    const original = git('rev-parse', 'HEAD');
    git('-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', 'tag', '-a', 'v9.9.3', '-m', 'fixture');
    const tags = git('show-ref', '--tags');
    const bin = join(sandbox, 'bin');
    mkdirSync(bin);
    mkdirSync(join(sandbox, 'tools/manual'), { recursive: true });
    copyFileSync(join(root, 'tools/manual/check-release.mjs'), join(sandbox, 'tools/manual/check-release.mjs'));
    // Match the native tooling image's relevant runtime; never let the host
    // Python accidentally satisfy a production guard dependency.
    for (const program of ['bash', 'git']) {
      symlinkSync(command(sandbox, 'bash', ['-c', `command -v ${program}`]), join(bin, program));
    }
    symlinkSync(process.execPath, join(bin, 'node'));
    const noPython = spawnSync('bash', ['-c', '! command -v python3'], { env: { PATH: bin } });
    assert.equal(noPython.status, 0);
    writeFileSync(join(bin, 'gh'), '#!/bin/sh\n[ "$GH_TOKEN" = fixture ] || exit 2\n[ "$*" = "api repos/fixture/guidelines/releases/tags/v9.9.3" ] || exit 3\n[ -n "$FIXTURE_BODY" ] || exit 22\nprintf "%s\\n" "$FIXTURE_BODY"\n', { mode: 0o755 });
    const script = wf('deploy-manual').jobs.deploy.steps.find(step => step.name === 'Require exact published stable tag and same-run build').run;
    const env = {
      PATH: bin, GH_TOKEN: 'fixture', GITHUB_REPOSITORY: 'fixture/guidelines',
      GITHUB_EVENT_NAME: 'push', VERSION: '9.9.3', RELEASE_TAG: 'v9.9.3', ARTIFACT_ID: '13',
      SOURCE: original, GITHUB_SHA: original, PLAN_RUN: '32', GITHUB_RUN_ID: '32',
      PLAN_ATTEMPT: '1', GITHUB_RUN_ATTEMPT: '1', REPLAY_TAG: '',
      FIXTURE_BODY: JSON.stringify(goodRelease),
    };
    const result = changes => spawnSync('bash', ['-c', script], { cwd: sandbox, env: { ...env, ...changes }, encoding: 'utf8' });
    const first = result({});
    assert.equal(first.status, 0, first.stderr);
    assert.equal(result({ GITHUB_RUN_ATTEMPT: '2' }).status, 0, 'normal delivery-only rerun');
    assert.equal(result({ GITHUB_EVENT_NAME: 'workflow_dispatch', REPLAY_TAG: 'v9.9.3' }).status, 0, 'exact replay');
    const prebuild = wf('manual-build').jobs.build.steps.find(step => step.name === 'Require the existing immutable stable release before rebuilding').run;
    const rebuild = body => spawnSync('bash', ['-c', prebuild], { cwd: sandbox, env: {
      ...env, MANUAL_VERSION: '9.9.3', REPLAY_TAG: 'v9.9.3', FIXTURE_BODY: JSON.stringify(body),
    }, encoding: 'utf8' });
    const allowed = rebuild(goodRelease);
    assert.equal(allowed.status, 0, allowed.stderr);
    for (const body of [{draft: true}, {prerelease: true}, {immutable: false}, {tag_name: 'v9.9.2'}, {assets: []},
      {assets: [...goodRelease.assets, goodRelease.assets[0]]},
      {assets: [goodRelease.assets[0], {...goodRelease.assets[1], state: 'new'}]}]) {
      const invalid = { ...goodRelease, ...body };
      assert.notEqual(result({ FIXTURE_BODY: JSON.stringify(invalid) }).status, 0);
      assert.notEqual(rebuild(invalid).status, 0);
    }
    assert.notEqual(result({ FIXTURE_BODY: '' }).status, 0, 'no published release');
    assert.notEqual(result({ GITHUB_RUN_ID: '40' }).status, 0);
    assert.notEqual(result({ GITHUB_EVENT_NAME: 'workflow_dispatch', REPLAY_TAG: 'v9.9.2' }).status, 0);
    commit();
    const different = git('rev-parse', 'HEAD');
    assert.notEqual(result({ SOURCE: different, GITHUB_SHA: different }).status, 0, 'tag points elsewhere');
    assert.equal(git('show-ref', '--tags'), tags);
  } finally {
    rmSync(sandbox, { recursive: true, force: true });
  }
});

test('deploy-manual takes the sealed attempt from manual-build, not the current run attempt', () => {
  const release = wf('release');
  assert.equal(
    release.jobs['deploy-manual'].with.attempt,
    '${{ needs.manual.outputs.attempt }}',
  );
  assert.notEqual(
    release.jobs['deploy-manual'].with.attempt,
    '${{ github.run_attempt }}',
  );
  assert.equal(
    wf('manual-build').on.workflow_call.outputs.attempt.value,
    '${{ inputs.attempt }}',
  );
});

const hasPython = spawnSync('python3', ['--version'], { encoding: 'utf8' }).status === 0;

test('delivery.py accepts a manual sealed at attempt 1 when the job is on attempt 2', {
  skip: hasPython ? false : 'python3 is not installed in the tooling image; tests/manual/test_manual.py runs this',
}, () => {
  const sandbox = mkdtempSync(join(tmpdir(), 'guidelines-sealed-attempt-'));
  try {
    const version = '9.9.3';
    const commit = '0123456789abcdef0123456789abcdef01234567';
    const run = '32';
    const html = join(sandbox, 'html');
    mkdirSync(html);
    writeFileSync(join(html, 'build.json'), JSON.stringify({
      version,
      edition: 'release',
      source_ref: `v${version}`,
      source_commit: commit,
      source_dirty: false,
      run_id: run,
      run_attempt: '1',
    }));
    const archive = join(sandbox, 'artifact.tar');
    execFileSync('tar', ['-cf', archive, '-C', html, 'build.json']);
    const result = spawnSync('python3', [
      join(root, 'tools/manual/delivery.py'),
      'archive', archive, version, commit, run, '1',
    ], {
      cwd: sandbox,
      encoding: 'utf8',
      env: { ...process.env, GITHUB_RUN_ATTEMPT: '2', GITHUB_RUN_ID: run },
    });
    assert.equal(result.status, 0, result.stderr);
  } finally {
    rmSync(sandbox, { recursive: true, force: true });
  }
});

test('verify, manual, and release share one release-action pin supporting fetch-based replay', () => {
  const pins = [
    ['verify', wf('verify').jobs['release-candidate'].uses, 'semantic-release-candidate.yml'],
    ['manual', wf('manual').jobs.version.uses, 'semantic-release-candidate.yml'],
    ['release', wf('release').jobs.release.uses, 'semantic-release.yml'],
  ];
  const versions = new Set();
  for (const [name, uses, workflow] of pins) {
    const pattern = new RegExp(
      `^Living-Proof-Labs/release-action/\\.github/workflows/${workflow.replace('.', '\\.')}@v(0|[1-9]\\d*)\\.(0|[1-9]\\d*)\\.(0|[1-9]\\d*)$`,
    );
    const match = uses.match(pattern);
    assert.ok(match, `${name} must pin ${workflow} at a released SemVer tag: ${uses}`);
    const [, major, minor, patch] = match.map(Number);
    assert.ok(
      major > 1 || (major === 1 && (minor > 5 || (minor === 5 && patch >= 10))),
      `${name} must pin release-action >= v1.5.10 for fetch-based replay_tag recovery`,
    );
    versions.add(`${major}.${minor}.${patch}`);
  }
  assert.equal(versions.size, 1, `expected aligned release-action tags, got ${[...versions].join(', ')}`);
});
