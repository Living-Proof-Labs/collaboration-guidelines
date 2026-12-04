// SPDX-License-Identifier: Apache-2.0
// The shared-host Ubuntu 24.04 install must survive an archive.ubuntu.com
// outage (issue #175). These tests drive environments/host/apt-install.sh
// against a stub apt-get that fails update when a configured source is down.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { spawnSync } from 'node:child_process';
import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const script = join(root, 'environments/host/apt-install.sh');
const installSh = join(root, 'environments/host/install.sh');
const hostWorkflow = join(root, '.github/workflows/host.yml');

const UBUNTU_AMD64_SOURCES = `Types: deb
URIs: http://archive.ubuntu.com/ubuntu/
Suites: noble noble-updates noble-backports
Components: main universe restricted multiverse
Signed-By: /usr/share/keyrings/ubuntu-archive-keyring.gpg

Types: deb
URIs: http://security.ubuntu.com/ubuntu/
Suites: noble-security
Components: main universe restricted multiverse
Signed-By: /usr/share/keyrings/ubuntu-archive-keyring.gpg
`;
const PROVIDER_SOURCES = `Types: deb
URIs: http://mirror.example.com/ubuntu/
Suites: noble noble-updates noble-backports noble-security
Components: main universe restricted multiverse
Signed-By: /usr/share/keyrings/ubuntu-archive-keyring.gpg
`;
const AZURE_PROVIDER_SOURCES = PROVIDER_SOURCES.replace(
  'http://mirror.example.com/ubuntu/',
  'http://azure.archive.ubuntu.com/ubuntu/',
);
const DEBIAN_SOURCES = `Types: deb
URIs: http://deb.debian.org/debian
Suites: trixie trixie-updates
Components: main
Signed-By: /usr/share/keyrings/debian-archive-keyring.gpg
`;
const UBUNTU_RELEASE = 'PRETTY_NAME="Ubuntu 24.04.3 LTS"\nID=ubuntu\nVERSION_CODENAME=noble\n';
const DEBIAN_RELEASE = 'PRETTY_NAME="Debian GNU/Linux 13 (trixie)"\nID=debian\nVERSION_CODENAME=trixie\n';

const STUB = `#!/bin/sh
uris=$(grep -h '^URIs:' "$LPL_APT_SOURCES_DIR"/* | tr '\\n' ' ')
printf '%s | %s\\n' "$*" "$uris" >> "$STUB_LOG"
case " $* " in
  *" update "*)
    for host in $STUB_DOWN; do
      case "$uris" in *"$host"*) echo "E: Failed to fetch from $host" >&2; exit 100;; esac
    done;;
esac
exit 0
`;

const HANGING_STUB = STUB.replace(
  'case "$uris" in *"$host"*) echo "E: Failed to fetch from $host" >&2; exit 100;; esac',
  'case "$uris" in *"$host"*) exec sleep 600;; esac',
);

function run({ osRelease, sources, arch, down, args = ['jq'], stubText = STUB, extra = {} }) {
  const dir = mkdtempSync(join(tmpdir(), 'host-apt-'));
  try {
    const binDir = join(dir, 'bin');
    mkdirSync(binDir);
    const stub = join(binDir, 'apt-get');
    writeFileSync(stub, stubText);
    chmodSync(stub, 0o755);
    const sourcesDir = join(dir, 'sources.list.d');
    mkdirSync(sourcesDir);
    const name = osRelease.includes('ubuntu') ? 'ubuntu.sources' : 'debian.sources';
    writeFileSync(join(sourcesDir, name), sources);
    const release = join(dir, 'os-release');
    writeFileSync(release, osRelease);
    const log = join(dir, 'apt.log');
    writeFileSync(log, '');
    const result = spawnSync('sh', [script, ...args], {
      encoding: 'utf8',
      timeout: 60_000,
      env: {
        ...process.env,
        PATH: `${binDir}:${process.env.PATH}`,
        LPL_APT_SOURCES_DIR: sourcesDir,
        LPL_OS_RELEASE: release,
        LPL_APT_ARCH: arch,
        STUB_LOG: log,
        STUB_DOWN: down.join(' '),
        ...extra,
      },
    });
    const calls = readFileSync(log, 'utf8')
      .split('\n')
      .filter(Boolean)
      .map(line => line.split(' | '));
    const after = readFileSync(join(sourcesDir, name), 'utf8');
    const names = readdirSync(sourcesDir).sort();
    return { result, calls, after, names };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

function updates(calls) {
  return calls.filter(([call]) => ` ${call}`.includes(' update')).map(([, uris]) => uris);
}

function installs(calls) {
  return calls.filter(([call]) => ` ${call} `.includes(' install '));
}

test('amd64 falls back to another mirror when the Ubuntu archive is down', () => {
  const { result, calls, after, names } = run({
    osRelease: UBUNTU_RELEASE,
    sources: UBUNTU_AMD64_SOURCES,
    arch: 'amd64',
    down: ['archive.ubuntu.com', 'security.ubuntu.com'],
    args: ['--no-install-recommends', 'git', 'jq'],
  });
  assert.equal(result.status, 0, result.stderr);
  const tried = updates(calls);
  assert.match(tried[0], /archive\.ubuntu\.com/);
  assert.ok(tried.length >= 2);
  const fallback = tried.at(-1);
  assert.equal(fallback.includes('archive.ubuntu.com') && !fallback.includes('azure.archive.ubuntu.com'), false);
  assert.doesNotMatch(fallback, /security\.ubuntu\.com/);
  assert.doesNotMatch(fallback, /ports\.ubuntu\.com/);
  const [install] = installs(calls);
  assert.equal(install[1], fallback);
  assert.match(install[0], /install -y --no-install-recommends git jq$/);
  assert.equal(after, UBUNTU_AMD64_SOURCES);
  assert.deepEqual(names, ['ubuntu.sources']);
  assert.match(result.stderr, /using .*(azure|mirror)/);
});

test('amd64 fallback serves every pocket with the archive keyring', () => {
  const dir = mkdtempSync(join(tmpdir(), 'host-apt-seen-'));
  try {
    const copyingStub = STUB.replace(
      'case " $* " in',
      'cat "$LPL_APT_SOURCES_DIR"/* > "$SEEN/$(wc -l < "$STUB_LOG")"\ncase " $* " in',
    );
    assert.notEqual(copyingStub, STUB);
    const { result } = run({
      osRelease: UBUNTU_RELEASE,
      sources: UBUNTU_AMD64_SOURCES,
      arch: 'amd64',
      down: ['archive.ubuntu.com', 'security.ubuntu.com'],
      stubText: copyingStub,
      extra: { SEEN: dir },
    });
    assert.equal(result.status, 0, result.stderr);
    const files = readdirSync(dir).sort((a, b) => Number(a) - Number(b));
    const final = readFileSync(join(dir, files.at(-1)), 'utf8');
    assert.match(final, /^Suites: noble noble-updates noble-backports noble-security$/m);
    assert.match(final, /Signed-By: \/usr\/share\/keyrings\/ubuntu-archive-keyring\.gpg/);
    assert.doesNotMatch(final, /Trusted/i);
    assert.doesNotMatch(final, /allow-insecure/i);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('every update retries, times out, and fails on any index error', () => {
  const { result, calls } = run({
    osRelease: UBUNTU_RELEASE,
    sources: UBUNTU_AMD64_SOURCES,
    arch: 'amd64',
    down: ['archive.ubuntu.com'],
  });
  assert.equal(result.status, 0, result.stderr);
  for (const [call] of calls) {
    assert.match(call, /-o Acquire::Retries=[1-9]/);
    assert.match(call, /-o Acquire::http::Timeout=[1-9][0-9]*/);
  }
  for (const [call] of calls) {
    if (` ${call}`.includes(' update')) {
      assert.match(call, /--error-on=any/);
    }
  }
});

test('amd64 uses the host sources when the archive is up', () => {
  const { result, calls, after } = run({
    osRelease: UBUNTU_RELEASE,
    sources: UBUNTU_AMD64_SOURCES,
    arch: 'amd64',
    down: [],
  });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(updates(calls).length, 1);
  assert.match(updates(calls)[0], /archive\.ubuntu\.com/);
  assert.equal(after, UBUNTU_AMD64_SOURCES);
});

test('amd64 fails clearly and restores sources when every mirror is down', () => {
  const { result, calls, after, names } = run({
    osRelease: UBUNTU_RELEASE,
    sources: UBUNTU_AMD64_SOURCES,
    arch: 'amd64',
    down: ['ubuntu.com', 'kernel.org', 'http'],
  });
  assert.notEqual(result.status, 0);
  assert.ok(updates(calls).length >= 3);
  assert.equal(installs(calls).length, 0);
  assert.match(result.stderr, /every apt source failed/);
  assert.equal(after, UBUNTU_AMD64_SOURCES);
  assert.deepEqual(names, ['ubuntu.sources']);
});

test('Debian keeps its own sources and does not fall back', () => {
  const ok = run({
    osRelease: DEBIAN_RELEASE,
    sources: DEBIAN_SOURCES,
    arch: 'amd64',
    down: [],
  });
  assert.equal(ok.result.status, 0, ok.result.stderr);
  assert.deepEqual(updates(ok.calls).map(uris => uris.includes('deb.debian.org')), [true]);
  assert.equal(ok.after, DEBIAN_SOURCES);

  const down = run({
    osRelease: DEBIAN_RELEASE,
    sources: DEBIAN_SOURCES,
    arch: 'amd64',
    down: ['deb.debian.org'],
  });
  assert.notEqual(down.result.status, 0);
  assert.equal(updates(down.calls).length, 1);
  assert.equal(down.after, DEBIAN_SOURCES);
  assert.equal(down.result.status, 100);
});

test('a provider mirror that is not the stock Ubuntu archive is left unchanged', () => {
  const ok = run({
    osRelease: UBUNTU_RELEASE,
    sources: PROVIDER_SOURCES,
    arch: 'amd64',
    down: [],
  });
  assert.equal(ok.result.status, 0, ok.result.stderr);
  assert.equal(updates(ok.calls).length, 1);
  assert.match(updates(ok.calls)[0], /mirror\.example\.com/);
  assert.equal(ok.after, PROVIDER_SOURCES);

  const down = run({
    osRelease: UBUNTU_RELEASE,
    sources: PROVIDER_SOURCES,
    arch: 'amd64',
    down: ['mirror.example.com'],
  });
  assert.notEqual(down.result.status, 0);
  assert.equal(updates(down.calls).length, 1);
  assert.doesNotMatch(down.result.stderr, /trying mirror/);
  assert.equal(down.after, PROVIDER_SOURCES);
});

test('an Azure Ubuntu mirror already in use is not rewritten to another fallback', () => {
  const { result, calls, after } = run({
    osRelease: UBUNTU_RELEASE,
    sources: AZURE_PROVIDER_SOURCES,
    arch: 'amd64',
    down: ['azure.archive.ubuntu.com'],
  });
  assert.notEqual(result.status, 0);
  assert.equal(updates(calls).length, 1);
  assert.doesNotMatch(result.stderr, /trying mirror/);
  assert.equal(after, AZURE_PROVIDER_SOURCES);
});

test('a silently dropped archive cannot stall the fallback', () => {
  assert.notEqual(HANGING_STUB, STUB);
  const started = Date.now();
  const { result, calls, after } = run({
    osRelease: UBUNTU_RELEASE,
    sources: UBUNTU_AMD64_SOURCES,
    arch: 'amd64',
    down: ['archive.ubuntu.com', 'security.ubuntu.com'],
    stubText: HANGING_STUB,
    extra: { LPL_APT_UPDATE_TIMEOUT: '2' },
  });
  assert.equal(result.status, 0, result.stderr);
  assert.ok(Date.now() - started < 30_000);
  // The stub's "archive.ubuntu.com" also matches azure.archive.ubuntu.com, so
  // the host sources and the first fallback both hang; the script must reach the next.
  assert.equal(updates(calls).length, 3);
  assert.match(updates(calls).at(-1), /mirrors\.edge\.kernel\.org/);
  const [install] = installs(calls);
  assert.match(install[1], /mirrors\.edge\.kernel\.org/);
  assert.equal(after, UBUNTU_AMD64_SOURCES);
});

test('each update attempt has a default time bound and is killed if it ignores SIGTERM', () => {
  const text = readFileSync(script, 'utf8');
  assert.match(
    text,
    /timeout -k 10 "\$\{LPL_APT_UPDATE_TIMEOUT:-[1-9][0-9]*\}" apt-get/,
  );
  assert.doesNotMatch(text, /timeout[^\n]*apt-get \$apt_options install/);
});

test('no call or source disables signature checks, and fallback order is image then azure then kernel.org', () => {
  const insecure = /allow-unauthenticated|AllowInsecureRepositories|AllowDowngradeToInsecure|AllowWeakRepositories|trusted\s*[=:]\s*yes|Check-Valid-Until|--force-yes|Verify-Peer|Verify-Host/i;
  const { result, calls, after } = run({
    osRelease: UBUNTU_RELEASE,
    sources: UBUNTU_AMD64_SOURCES,
    arch: 'amd64',
    down: ['ubuntu.com', 'kernel.org'],
  });
  assert.notEqual(result.status, 0);
  const tried = updates(calls);
  assert.equal(tried.length, 3, tried);
  assert.match(tried[0], /http:\/\/archive\.ubuntu\.com\/ubuntu\//);
  assert.match(tried[0], /http:\/\/security\.ubuntu\.com\/ubuntu\//);
  assert.equal(tried[1].trim(), 'URIs: http://azure.archive.ubuntu.com/ubuntu/');
  assert.equal(tried[2].trim(), 'URIs: http://mirrors.edge.kernel.org/ubuntu/');
  assert.equal(after, UBUNTU_AMD64_SOURCES);
  for (const [call] of calls) assert.doesNotMatch(call, insecure);
  const text = readFileSync(script, 'utf8');
  assert.doesNotMatch(text, insecure);
  assert.equal([...text.matchAll(/Signed-By:/g)].length, 1);
  assert.match(text, /Signed-By: \/usr\/share\/keyrings\/ubuntu-archive-keyring\.gpg/);
});

test('the shared-host installer and host job use the resilient apt path with a job timeout', () => {
  const installer = readFileSync(installSh, 'utf8');
  assert.match(installer, /apt-install\.sh/);
  assert.doesNotMatch(installer, /apt-get\s+(update|install)/);
  const dockerfile = readFileSync(join(root, 'environments/host/Dockerfile'), 'utf8');
  assert.match(dockerfile, /bash \/opt\/living-proof-host\/install\.sh/);
  assert.doesNotMatch(dockerfile, /apt-get\s+(update|install)/);
  const workflow = readFileSync(hostWorkflow, 'utf8');
  const hostJob = workflow.split(/^\s{2}host:\s*$/m)[1] ?? '';
  const timeout = hostJob.match(/^\s{4}timeout-minutes:\s*([1-9][0-9]*)\s*$/m);
  assert.ok(timeout, 'host.yml job host needs timeout-minutes');
  assert.ok(Number(timeout[1]) >= 15, timeout[1]);
});

test('usage error without packages does not call apt-get', () => {
  const { result, calls } = run({
    osRelease: UBUNTU_RELEASE,
    sources: UBUNTU_AMD64_SOURCES,
    arch: 'amd64',
    down: [],
    args: [],
  });
  assert.equal(result.status, 2);
  assert.deepEqual(calls, []);
  assert.match(result.stderr, /usage:/);
});
