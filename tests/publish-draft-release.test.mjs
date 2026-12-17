// SPDX-License-Identifier: Apache-2.0
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { test } from 'node:test';
import { isTransientGhError, publishDraftRelease, resolveAssets } from '../.github/actions/publish-draft-release/publish.mjs';

const ROOT = resolve(import.meta.dirname, '..');

function makeFixtureDir() {
  const dir = mkdtempSync(join(tmpdir(), 'publish-draft-test-'));
  mkdirSync(join(dir, 'dist'), { recursive: true });
  writeFileSync(join(dir, 'dist', 'pkg-1.0.0-py3-none-any.whl'), 'wheel-bytes-v1\n');
  writeFileSync(join(dir, 'dist', 'pkg-1.0.0.tar.gz'), 'sdist-bytes-v1\n');
  writeFileSync(join(dir, 'dist', 'SHA256SUMS'), 'checksums-v1\n');
  return dir;
}

test('resolveAssets expands globs and literal paths and rejects bad inputs', () => {
  const dir = makeFixtureDir();
  try {
    const assets = resolveAssets('dist/*.whl\ndist/*.tar.gz\ndist/SHA256SUMS', dir);
    assert.deepEqual(
      assets.map(a => a.basename),
      ['pkg-1.0.0-py3-none-any.whl', 'pkg-1.0.0.tar.gz', 'SHA256SUMS'],
    );

    // Deduplicates identical paths
    const deduped = resolveAssets('dist/SHA256SUMS dist/SHA256SUMS', dir);
    assert.equal(deduped.length, 1);

    // Rejects unmatched glob
    assert.throws(() => resolveAssets('dist/*.deb', dir), /matched no files/);

    // Rejects missing literal file
    assert.throws(() => resolveAssets('dist/missing.whl', dir), /not found/);

    // Rejects directory path
    assert.throws(() => resolveAssets('dist', dir), /not found/);

    // Rejects duplicate basenames from different directories
    mkdirSync(join(dir, 'other'), { recursive: true });
    writeFileSync(join(dir, 'other', 'SHA256SUMS'), 'other-checksums\n');
    assert.throws(() => resolveAssets('dist/SHA256SUMS other/SHA256SUMS', dir), /Duplicate asset filename/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('publishDraftRelease rejects non-draft releases before uploading', async () => {
  const dir = makeFixtureDir();
  const calls = [];
  try {
    await assert.rejects(
      () => publishDraftRelease({
        tag: 'v1.0.0',
        assetsInput: 'dist/SHA256SUMS',
        repository: 'Living-Proof-Labs/example',
        token: 'tok',
        cwd: dir,
        gh(args) {
          calls.push(args);
          return JSON.stringify({ isDraft: false, url: 'https://github.com/Living-Proof-Labs/example/releases/tag/v1.0.0' });
        },
      }),
      /unpublished draft release/,
    );
    assert.equal(calls.length, 1);
    assert.equal(calls[0][1], 'view');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('publishDraftRelease validates tag, repository, token, and verify-download', async () => {
  const dir = makeFixtureDir();
  try {
    await assert.rejects(
      () => publishDraftRelease({ tag: 'main', assetsInput: 'dist/SHA256SUMS', repository: 'Living-Proof-Labs/example', token: 'tok', cwd: dir }),
      /stable version tag/,
    );
    await assert.rejects(
      () => publishDraftRelease({ tag: 'v1.0.0-rc.1', assetsInput: 'dist/SHA256SUMS', repository: 'Living-Proof-Labs/example', token: 'tok', cwd: dir }),
      /stable version tag/,
    );
    await assert.rejects(
      () => publishDraftRelease({ tag: 'v1.0.0', assetsInput: 'dist/SHA256SUMS', repository: 'bad-repo', token: 'tok', cwd: dir }),
      /owner\/repo/,
    );
    await assert.rejects(
      () => publishDraftRelease({ tag: 'v1.0.0', assetsInput: 'dist/SHA256SUMS', repository: 'Living-Proof-Labs/example', token: '', cwd: dir }),
      /token/,
    );
    await assert.rejects(
      () => publishDraftRelease({ tag: 'v1.0.0', assetsInput: 'dist/SHA256SUMS', repository: 'Living-Proof-Labs/example', token: 'tok', verifyDownload: 'maybe', cwd: dir }),
      /verify-download/,
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('publishDraftRelease uploads, appends notes, publishes, and verifies anonymous HTTP download', async () => {
  const dir = makeFixtureDir();
  writeFileSync(join(dir, 'extra-notes.md'), '## Registry\n\nVerified digest.\n');
  const outputPath = join(dir, 'github_output');

  const filesByName = new Map([
    ['pkg-1.0.0-py3-none-any.whl', readFileSync(join(dir, 'dist', 'pkg-1.0.0-py3-none-any.whl'))],
    ['pkg-1.0.0.tar.gz', readFileSync(join(dir, 'dist', 'pkg-1.0.0.tar.gz'))],
    ['SHA256SUMS', readFileSync(join(dir, 'dist', 'SHA256SUMS'))],
  ]);

  let published = false;
  let requestCount = 0;
  let sawAuthHeader = false;
  const server = createServer((req, res) => {
    requestCount += 1;
    if (req.headers.authorization) sawAuthHeader = true;
    const name = decodeURIComponent(req.url.replace(/^\//, ''));
    // Simulate one transient 404 on the first request right after --draft=false.
    if (requestCount === 1) {
      res.writeHead(404);
      res.end('propagating');
      return;
    }
    const data = filesByName.get(name);
    if (!data) {
      res.writeHead(404);
      res.end('not found');
      return;
    }
    res.writeHead(200);
    res.end(data);
  });

  await new Promise(resolvePromise => server.listen(0, '127.0.0.1', resolvePromise));
  const { port } = server.address();
  const calls = [];
  let editedNotes = '';

  try {
    const result = await publishDraftRelease({
      tag: 'v1.0.0',
      assetsInput: 'dist/*.whl\ndist/*.tar.gz\ndist/SHA256SUMS',
      repository: 'Living-Proof-Labs/example',
      token: 'secret-token',
      notesAppendFile: 'extra-notes.md',
      cwd: dir,
      downloadBaseUrl: `http://127.0.0.1:${port}`,
      sleep: async () => {},
      githubOutputPath: outputPath,
      gh(args) {
        calls.push(args);
        if (args[1] === 'view' && args.includes('--jq')) {
          return 'Initial release notes.\n';
        }
        if (args[1] === 'view') {
          return JSON.stringify({
            isDraft: !published,
            url: 'https://github.com/Living-Proof-Labs/example/releases/tag/v1.0.0',
          });
        }
        if (args[1] === 'upload') {
          assert.ok(args.includes('--clobber'));
          return '';
        }
        if (args[1] === 'edit') {
          assert.ok(args.includes('--draft=false'));
          const notesIdx = args.indexOf('--notes-file');
          assert.ok(notesIdx !== -1);
          editedNotes = readFileSync(args[notesIdx + 1], 'utf8');
          published = true;
          return '';
        }
        throw new Error(`Unexpected gh call: ${args.join(' ')}`);
      },
    });

    assert.equal(result.releaseUrl, 'https://github.com/Living-Proof-Labs/example/releases/tag/v1.0.0');
    assert.equal(sawAuthHeader, false);
    assert.match(editedNotes, /^Initial release notes\.\n\n## Registry\n\nVerified digest\.\n$/);
    assert.equal(readFileSync(outputPath, 'utf8'), 'release-url=https://github.com/Living-Proof-Labs/example/releases/tag/v1.0.0\n');
    assert.deepEqual(
      calls.map(c => c[1]),
      ['view', 'upload', 'view', 'edit', 'view'],
    );
  } finally {
    server.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test('publishDraftRelease fails when public download returns wrong checksum', async () => {
  const dir = makeFixtureDir();
  const server = createServer((req, res) => {
    res.writeHead(200);
    res.end('corrupted-bytes');
  });
  await new Promise(resolvePromise => server.listen(0, '127.0.0.1', resolvePromise));
  const { port } = server.address();
  let published = false;

  try {
    await assert.rejects(
      () => publishDraftRelease({
        tag: 'v1.0.0',
        assetsInput: 'dist/SHA256SUMS',
        repository: 'Living-Proof-Labs/example',
        token: 'tok',
        cwd: dir,
        downloadBaseUrl: `http://127.0.0.1:${port}`,
        sleep: async () => {},
        gh(args) {
          if (args[1] === 'view') {
            return JSON.stringify({
              isDraft: !published,
              url: 'https://github.com/Living-Proof-Labs/example/releases/tag/v1.0.0',
            });
          }
          if (args[1] === 'edit') published = true;
          return '';
        },
      }),
      /SHA-256 mismatch/,
    );
  } finally {
    server.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

function strictFixture(dir, { published = false, names = ['SHA256SUMS'], mutateAfterUpload } = {}) {
  const calls = [];
  let assets = names.map((name, i) => ({ id: i + 1, name, state: 'uploaded' }));
  const bytes = new Map(assets.map(asset => [asset.id, readFileSync(join(dir, 'dist', asset.name))]));
  return {
    calls, bytes,
    get assets() { return assets; },
    gh(args, options) {
      calls.push(args);
      if (args[1] === 'view') return JSON.stringify({ apiUrl: 'https://api.github.com/repos/Living-Proof-Labs/example/releases/42', tagName: 'v1.0.0', isDraft: !published,
        url: 'https://github.com/Living-Proof-Labs/example/releases/tag/v1.0.0' });
      if (args[0] === 'api' && args.includes('--paginate')) {
        // Deliberately split pages to exercise complete inventory verification.
        return JSON.stringify([assets.slice(0, 1), assets.slice(1)]);
      }
      if (args[0] === 'api') {
        assert.equal(options.encoding, null);
        return bytes.get(Number(args[1].split('/').at(-1)));
      }
      if (args[1] === 'upload') {
        assert.ok(!args.includes('--clobber'));
        for (const path of args.slice(3, args.indexOf('--repo'))) {
          const asset = { id: assets.length + 1, name: path.split('/').at(-1), state: 'uploaded' };
          assets.push(asset);
          bytes.set(asset.id, readFileSync(path));
        }
        mutateAfterUpload?.(assets, bytes);
        return '';
      }
      if (args[1] === 'edit') { published = true; return ''; }
      throw new Error(`Unexpected call: ${args}`);
    },
  };
}

function strictOptions(dir, store, extra = {}) {
  return { tag: 'v1.0.0', repository: 'Living-Proof-Labs/example', token: 'fixture-token',
    assetsInput: 'dist/*', assetPolicy: 'strict', verifyDownload: 'false', cwd: dir,
    gh: store.gh, ...extra };
}

test('strict resumes matching binary assets, uploads only missing files and checks all pages before publish', async () => {
  const dir = makeFixtureDir();
  try {
    writeFileSync(join(dir, 'dist', 'SHA256SUMS'), Buffer.from([0, 128, 255, 10]));
    const store = strictFixture(dir);
    await publishDraftRelease(strictOptions(dir, store));
    const upload = store.calls.find(args => args[1] === 'upload');
    assert.equal(upload.slice(3, upload.indexOf('--repo')).length, 2);
    assert.ok(!upload.some(arg => arg.endsWith('/SHA256SUMS')));
    assert.equal(store.calls.filter(args => args.includes('--paginate')).length, 3);
    const editIndex = store.calls.findIndex(args => args[1] === 'edit');
    assert.equal(store.calls.slice(0, editIndex).filter(args => args.includes('--paginate')).length, 2);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

for (const defect of ['bytes', 'unexpected', 'duplicate', 'incomplete']) {
  test(`strict refuses ${defect} before any write`, async () => {
    const dir = makeFixtureDir();
    try {
      const store = strictFixture(dir);
      if (defect === 'bytes') store.bytes.set(1, Buffer.from('wrong'));
      if (defect === 'unexpected') store.assets.push({ id: 2, name: 'extra', state: 'uploaded' });
      if (defect === 'duplicate') store.assets.push({ ...store.assets[0] });
      if (defect === 'incomplete') store.assets[0].state = 'starter';
      await assert.rejects(publishDraftRelease(strictOptions(dir, store)), /mismatch|Unexpected|Incomplete/);
      assert.ok(!store.calls.some(args => ['upload', 'edit'].includes(args[1])));
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });
}

for (const defect of ['missing', 'bytes', 'extra', 'incomplete']) {
  test(`strict rechecks ${defect} after uploads and refuses publication`, async () => {
    const dir = makeFixtureDir();
    try {
      const store = strictFixture(dir, { mutateAfterUpload(assets, bytes) {
        if (defect === 'missing') assets.pop();
        if (defect === 'bytes') bytes.set(1, Buffer.from('changed'));
        if (defect === 'extra') assets.push({ id: 99, name: 'extra', state: 'uploaded' });
        if (defect === 'incomplete') assets[1].state = 'starter';
      } });
      await assert.rejects(publishDraftRelease(strictOptions(dir, store)), /Missing|mismatch|Unexpected|Incomplete/);
      assert.ok(!store.calls.some(args => args[1] === 'edit'));
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });
}

test('strict exact published rerun only reads, checks bytes, and emits the URL without appending notes', async () => {
  const dir = makeFixtureDir();
  try {
    const store = strictFixture(dir, { published: true });
    writeFileSync(join(dir, 'notes.md'), 'Do not append twice');
    const output = join(dir, 'output');
    await publishDraftRelease(strictOptions(dir, store, { assetsInput: 'dist/SHA256SUMS', notesAppendFile: 'notes.md', githubOutputPath: output }));
    assert.ok(store.calls.every(args => args[0] === 'api' || args[1] === 'view'));
    assert.match(readFileSync(output, 'utf8'), /^release-url=https:/);
    store.bytes.set(1, Buffer.from('wrong'));
    await assert.rejects(publishDraftRelease(strictOptions(dir, store, { assetsInput: 'dist/SHA256SUMS' })), /mismatch/);
    store.bytes.set(1, readFileSync(join(dir, 'dist', 'SHA256SUMS')));
    await assert.rejects(publishDraftRelease(strictOptions(dir, store)), /Missing/);
    assert.ok(store.calls.every(args => args[0] === 'api' || args[1] === 'view'));
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

function resetDownloads(store, failures) {
  const downloads = [];
  const sleeps = [];
  const gh = (args, options) => {
    if (args[0] === 'api' && !args.includes('--paginate')) {
      downloads.push(args[1]);
      if (failures-- > 0) {
        throw new Error('Command failed: gh api: read tcp: connection reset by peer');
      }
    }
    return store.gh(args, options);
  };
  return { gh, downloads, sleeps, sleep: async ms => { sleeps.push(ms); } };
}

test('strict asset re-download retries a connection reset and then publishes', async () => {
  const dir = makeFixtureDir();
  try {
    const store = strictFixture(dir, { names: ['SHA256SUMS', 'pkg-1.0.0.tar.gz', 'pkg-1.0.0-py3-none-any.whl'] });
    const flaky = resetDownloads(store, 1);
    await publishDraftRelease(strictOptions(dir, store, { gh: flaky.gh, sleep: flaky.sleep }));
    assert.ok(store.calls.some(args => args[1] === 'edit'));
    assert.deepEqual(flaky.sleeps, [1000]);
    // 3 strict passes x 3 assets, plus the one reset attempt.
    assert.equal(flaky.downloads.length, 10);
    assert.equal(flaky.downloads[0], flaky.downloads[1]);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('strict asset re-download gives up after bounded retries without publishing', async () => {
  const dir = makeFixtureDir();
  try {
    const store = strictFixture(dir);
    const flaky = resetDownloads(store, Infinity);
    await assert.rejects(publishDraftRelease(strictOptions(dir, store, { gh: flaky.gh, sleep: flaky.sleep })), /connection reset/);
    assert.deepEqual(flaky.sleeps, [1000, 2000]);
    assert.equal(flaky.downloads.length, 3);
    assert.ok(!store.calls.some(args => ['upload', 'edit'].includes(args[1])));
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('strict asset SHA-256 mismatch fails at once without retrying', async () => {
  const dir = makeFixtureDir();
  try {
    const store = strictFixture(dir);
    store.bytes.set(1, Buffer.from('wrong'));
    const counted = resetDownloads(store, 0);
    await assert.rejects(publishDraftRelease(strictOptions(dir, store, { gh: counted.gh, sleep: counted.sleep })), /mismatch/);
    assert.deepEqual(counted.sleeps, []);
    assert.equal(counted.downloads.length, 1);
    assert.ok(!store.calls.some(args => ['upload', 'edit'].includes(args[1])));
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('strict policy is wired through the actual action CLI and preserves binary authenticated downloads', async () => {
  const { execFileSync } = await import('node:child_process');
  const { chmodSync } = await import('node:fs');
  const dir = makeFixtureDir();
  try {
    const bytes = Buffer.from([0, 255, 128, 42]);
    writeFileSync(join(dir, 'dist', 'SHA256SUMS'), bytes);
    const ghPath = join(dir, 'gh');
    writeFileSync(ghPath, `#!/usr/bin/env node
const args = process.argv.slice(2);
if (args[0] === 'release' && args[1] === 'view') {
 console.log(JSON.stringify({apiUrl:'https://api.github.com/repos/Living-Proof-Labs/example/releases/42',tagName:'v1.0.0',isDraft:false,url:'https://github.com/Living-Proof-Labs/example/releases/tag/v1.0.0'}));
} else if (args.includes('--paginate')) {
 console.log(JSON.stringify([[{id:1,name:'SHA256SUMS',state:'uploaded'}]]));
} else if (args[0] === 'api' && args[1].endsWith('/assets/1')) {
 process.stdout.write(Buffer.from([0,255,128,42]));
} else { throw new Error('Mutation or unexpected command: '+args); }
`);
    chmodSync(ghPath, 0o755);
    const action = readFileSync(join(ROOT, '.github/actions/publish-draft-release/action.yml'), 'utf8');
    assert.match(action, /PUBLISH_ASSET_POLICY: \$\{\{ inputs.asset-policy \}\}/);
    execFileSync(process.execPath, [join(ROOT, '.github/actions/publish-draft-release/publish.mjs')], {
      cwd: dir, env: { ...process.env, PATH: `${dir}:${process.env.PATH}`, GH_TOKEN: 'fixture-token',
        PUBLISH_TAG: 'v1.0.0', PUBLISH_REPOSITORY: 'Living-Proof-Labs/example', PUBLISH_ASSETS: 'dist/SHA256SUMS',
        PUBLISH_ASSET_POLICY: 'strict', PUBLISH_VERIFY_DOWNLOAD: 'false', PUBLISH_NOTES_APPEND_FILE: '', GITHUB_OUTPUT: join(dir, 'output') },
    });
    assert.match(readFileSync(join(dir, 'output'), 'utf8'), /releases\/tag\/v1.0.0/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

for (const changed of ['identity', 'published']) {
  test(`strict refuses ${changed} release during final validation`, async () => {
    const dir = makeFixtureDir();
    try {
      const store = strictFixture(dir);
      const original = store.gh;
      let reads = 0;
      store.gh = (args, options) => {
        const result = original(args, options);
        if (args[1] !== 'view' || ++reads !== 2) return result;
        const release = JSON.parse(result);
        if (changed === 'identity') release.apiUrl = 'https://api.github.com/repos/Living-Proof-Labs/example/releases/99';
        else release.isDraft = false;
        return JSON.stringify(release);
      };
      await assert.rejects(publishDraftRelease(strictOptions(dir, store)), /identity|changed before publication/);
      assert.ok(!store.calls.some(args => args[1] === 'edit'));
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });
}

test('strict complete matching draft skips upload; invalid policy makes no API call', async () => {
  const dir = makeFixtureDir();
  try {
    const store = strictFixture(dir);
    await assert.rejects(publishDraftRelease(strictOptions(dir, store, { assetPolicy: 'unknown' })), /asset-policy/);
    assert.equal(store.calls.length, 0);
    await publishDraftRelease(strictOptions(dir, store, { assetsInput: 'dist/SHA256SUMS' }));
    assert.ok(!store.calls.some(args => args[1] === 'upload'));
    assert.equal(store.calls.filter(args => args[1] === 'edit').length, 1);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('actual CLI accepts an untagged draft display URL and verifies canonical published identity', async () => {
  const { execFileSync } = await import('node:child_process');
  const { chmodSync } = await import('node:fs');
  const dir = makeFixtureDir();
  try {
    const ghPath = join(dir, 'gh');
    writeFileSync(ghPath, `#!/usr/bin/env node
const fs = require('node:fs');
const args = process.argv.slice(2);
fs.appendFileSync('calls.jsonl', JSON.stringify(args)+'\\n');
const published = fs.existsSync('published');
if (args[0] === 'release' && args[1] === 'view') {
 console.log(JSON.stringify({apiUrl:'https://api.github.com/repos/Living-Proof-Labs/example/releases/42',tagName:'v1.0.0',isDraft:!published,url:'https://github.com/Living-Proof-Labs/example/releases/tag/'+(published ? 'v1.0.0' : 'untagged-deadbeef')}));
} else if (args.includes('--paginate')) {
 console.log(JSON.stringify([[{id:1,name:'SHA256SUMS',state:'uploaded'}]]));
} else if (args[0] === 'api' && args[1].endsWith('/assets/1')) {
 process.stdout.write(fs.readFileSync('dist/SHA256SUMS'));
} else if (args[0] === 'release' && args[1] === 'edit' && args.includes('--draft=false')) {
 fs.writeFileSync('published','yes');
} else { throw new Error('Unexpected command: '+args); }
`);
    chmodSync(ghPath, 0o755);
    execFileSync(process.execPath, [join(ROOT, '.github/actions/publish-draft-release/publish.mjs')], {
      cwd: dir, env: { ...process.env, PATH: `${dir}:${process.env.PATH}`, GH_TOKEN: 'fixture-token',
        PUBLISH_TAG: 'v1.0.0', PUBLISH_REPOSITORY: 'Living-Proof-Labs/example', PUBLISH_ASSETS: 'dist/SHA256SUMS',
        PUBLISH_ASSET_POLICY: 'strict', PUBLISH_VERIFY_DOWNLOAD: 'false', PUBLISH_NOTES_APPEND_FILE: '', GITHUB_OUTPUT: join(dir, 'output') },
    });
    assert.equal(readFileSync(join(dir, 'output'), 'utf8'), 'release-url=https://github.com/Living-Proof-Labs/example/releases/tag/v1.0.0\n');
    const calls = readFileSync(join(dir, 'calls.jsonl'), 'utf8').trim().split('\n').map(JSON.parse);
    assert.equal(calls.filter(args => args[1] === 'edit').length, 1);
    assert.equal(calls.filter(args => args[1] === 'view').length, 3);
    assert.ok(!calls.some(args => args[1] === 'upload'));
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

for (const defect of ['public-url', 'release-id', 'tag']) {
  test(`strict rejects changed ${defect} after publication`, async () => {
    const dir = makeFixtureDir();
    try {
      const store = strictFixture(dir);
      const original = store.gh;
      store.gh = (args, options) => {
        const result = original(args, options);
        if (args[1] !== 'view') return result;
        const release = JSON.parse(result);
        if (!release.isDraft) {
          if (defect === 'public-url') release.url = release.url.replace('v1.0.0', 'untagged-deadbeef');
          if (defect === 'release-id') release.apiUrl = release.apiUrl.replace('/42', '/99');
          if (defect === 'tag') release.tagName = 'v2.0.0';
        }
        return JSON.stringify(release);
      };
      const output = join(dir, 'output');
      await assert.rejects(publishDraftRelease(strictOptions(dir, store, { githubOutputPath: output })), /identity/);
      assert.equal(store.calls.filter(args => args[1] === 'edit').length, 1);
      const { existsSync } = await import('node:fs');
      assert.ok(!existsSync(output));
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });
}

test('isTransientGhError matches 5xx and connection errors and rejects 4xx and non-transient errors', () => {
  for (const err of [
    new Error('Command failed: gh release edit v2.2.0 --draft=false\nHTTP 503: No server is currently available to service your request'),
    Object.assign(new Error('Command failed'), { stderr: Buffer.from('HTTP 502: Bad Gateway\n') }),
    new Error('HTTP 500: Internal Server Error'),
    new Error('HTTP 504: Gateway Timeout'),
    new Error('HTTP/2 503'),
    new Error('read tcp 10.0.0.1:12345->140.82.114.6:443: connection reset by peer'),
    new Error('dial tcp 140.82.114.6:443: i/o timeout'),
    Object.assign(new Error('socket failed'), { code: 'ECONNRESET' }),
    new Error('TLS handshake timeout'),
    new Error('Post "https://api.github.com/graphql": EOF'),
    new Error('context deadline exceeded (Client.Timeout exceeded while awaiting headers)'),
    new Error('http2: server sent GOAWAY and closed the connection'),
  ]) {
    assert.equal(isTransientGhError(err), true, `Expected transient: ${err.message}`);
  }

  for (const err of [
    new Error('Command failed: gh release edit\nHTTP 403: Resource not accessible by integration'),
    new Error('HTTP 404: Not Found'),
    new Error('HTTP 422: Validation Failed'),
    new Error('HTTP 429: Too Many Requests'),
    Object.assign(new Error('Command failed'), { stderr: Buffer.from('HTTP 401: Bad credentials') }),
    new Error('release not found'),
    new Error(''),
    null,
  ]) {
    assert.equal(isTransientGhError(err), false, `Expected non-transient: ${err?.message}`);
  }
});

test('publishDraftRelease retries transient 503 on gh release edit --draft=false and verifies publication', async () => {
  const dir = makeFixtureDir();
  const output = join(dir, 'output');
  const sleeps = [];
  const calls = [];
  let published = false;
  let editAttempts = 0;

  try {
    const result = await publishDraftRelease({
      tag: 'v1.0.0',
      assetsInput: 'dist/SHA256SUMS',
      repository: 'Living-Proof-Labs/example',
      token: 'tok',
      verifyDownload: 'false',
      cwd: dir,
      githubOutputPath: output,
      sleep: async ms => { sleeps.push(ms); },
      gh(args) {
        calls.push(args);
        if (args[1] === 'view') {
          return JSON.stringify({
            isDraft: !published,
            url: 'https://github.com/Living-Proof-Labs/example/releases/tag/v1.0.0',
          });
        }
        if (args[1] === 'upload') return '';
        if (args[1] === 'edit') {
          editAttempts += 1;
          if (editAttempts < 3) {
            throw new Error('HTTP 503: No server is currently available to service your request');
          }
          published = true;
          return '';
        }
        throw new Error(`Unexpected gh call: ${args.join(' ')}`);
      },
    });

    assert.equal(editAttempts, 3);
    assert.deepEqual(sleeps, [1000, 2000]);
    assert.equal(result.releaseUrl, 'https://github.com/Living-Proof-Labs/example/releases/tag/v1.0.0');
    assert.equal(readFileSync(output, 'utf8'), 'release-url=https://github.com/Living-Proof-Labs/example/releases/tag/v1.0.0\n');
    assert.deepEqual(calls.map(c => c[1]), ['view', 'upload', 'edit', 'view', 'edit', 'view', 'edit', 'view']);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('publishDraftRelease stops retrying gh release edit after bounded 5xx failures without writing output', async () => {
  const dir = makeFixtureDir();
  const output = join(dir, 'output');
  const sleeps = [];
  let editAttempts = 0;

  try {
    await assert.rejects(
      () => publishDraftRelease({
        tag: 'v1.0.0',
        assetsInput: 'dist/SHA256SUMS',
        repository: 'Living-Proof-Labs/example',
        token: 'tok',
        verifyDownload: 'false',
        cwd: dir,
        githubOutputPath: output,
        sleep: async ms => { sleeps.push(ms); },
        gh(args) {
          if (args[1] === 'view') {
            return JSON.stringify({ isDraft: true, url: 'https://github.com/Living-Proof-Labs/example/releases/tag/v1.0.0' });
          }
          if (args[1] === 'upload') return '';
          if (args[1] === 'edit') {
            editAttempts += 1;
            throw new Error('HTTP 503: No server is currently available to service your request');
          }
          throw new Error(`Unexpected gh call: ${args.join(' ')}`);
        },
      }),
      /HTTP 503/,
    );
    assert.equal(editAttempts, 3);
    assert.deepEqual(sleeps, [1000, 2000]);
    const { existsSync } = await import('node:fs');
    assert.ok(!existsSync(output));
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('publishDraftRelease fails immediately on 4xx errors without retrying', async () => {
  const dir = makeFixtureDir();
  const sleeps = [];
  let editAttempts = 0;

  try {
    await assert.rejects(
      () => publishDraftRelease({
        tag: 'v1.0.0',
        assetsInput: 'dist/SHA256SUMS',
        repository: 'Living-Proof-Labs/example',
        token: 'tok',
        verifyDownload: 'false',
        cwd: dir,
        sleep: async ms => { sleeps.push(ms); },
        gh(args) {
          if (args[1] === 'view') {
            return JSON.stringify({ isDraft: true, url: 'https://github.com/Living-Proof-Labs/example/releases/tag/v1.0.0' });
          }
          if (args[1] === 'upload') return '';
          if (args[1] === 'edit') {
            editAttempts += 1;
            throw new Error('HTTP 403: Resource not accessible by integration');
          }
          throw new Error(`Unexpected gh call: ${args.join(' ')}`);
        },
      }),
      /HTTP 403/,
    );
    assert.equal(editAttempts, 1);
    assert.deepEqual(sleeps, []);

    let viewAttempts = 0;
    await assert.rejects(
      () => publishDraftRelease({
        tag: 'v1.0.0',
        assetsInput: 'dist/SHA256SUMS',
        repository: 'Living-Proof-Labs/example',
        token: 'tok',
        verifyDownload: 'false',
        cwd: dir,
        sleep: async ms => { sleeps.push(ms); },
        gh() {
          viewAttempts += 1;
          throw new Error('HTTP 404: Not Found');
        },
      }),
      /HTTP 404/,
    );
    assert.equal(viewAttempts, 1);
    assert.deepEqual(sleeps, []);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('publishDraftRelease retries transient 5xx/connection errors on view, upload, notes lookup, and post-edit re-check', async () => {
  const dir = makeFixtureDir();
  writeFileSync(join(dir, 'extra.md'), 'Extra notes.\n');
  const sleeps = [];
  let published = false;
  const counts = { beforeView: 0, upload: 0, notesView: 0, afterView: 0 };

  try {
    const result = await publishDraftRelease({
      tag: 'v1.0.0',
      assetsInput: 'dist/SHA256SUMS',
      repository: 'Living-Proof-Labs/example',
      token: 'tok',
      notesAppendFile: 'extra.md',
      verifyDownload: 'false',
      cwd: dir,
      sleep: async ms => { sleeps.push(ms); },
      gh(args) {
        if (args[1] === 'view' && args.includes('--jq')) {
          counts.notesView += 1;
          if (counts.notesView === 1) throw new Error('HTTP 502: Bad Gateway');
          return 'Initial notes\n';
        }
        if (args[1] === 'view' && !published) {
          counts.beforeView += 1;
          if (counts.beforeView === 1) throw new Error('dial tcp: i/o timeout');
          return JSON.stringify({ isDraft: true, url: 'https://github.com/Living-Proof-Labs/example/releases/tag/v1.0.0' });
        }
        if (args[1] === 'upload') {
          counts.upload += 1;
          if (counts.upload === 1) throw new Error('HTTP 500: Internal Server Error');
          return '';
        }
        if (args[1] === 'edit') {
          published = true;
          return '';
        }
        if (args[1] === 'view' && published) {
          counts.afterView += 1;
          if (counts.afterView === 1) throw new Error('HTTP 504: Gateway Timeout');
          return JSON.stringify({ isDraft: false, url: 'https://github.com/Living-Proof-Labs/example/releases/tag/v1.0.0' });
        }
        throw new Error(`Unexpected gh call: ${args.join(' ')}`);
      },
    });

    assert.equal(result.releaseUrl, 'https://github.com/Living-Proof-Labs/example/releases/tag/v1.0.0');
    assert.deepEqual(counts, { beforeView: 2, upload: 2, notesView: 2, afterView: 2 });
    assert.deepEqual(sleeps, [1000, 1000, 1000, 1000]);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('actual CLI retries a transient 503 stderr failure from gh release edit --draft=false', async () => {
  const { execFileSync } = await import('node:child_process');
  const { chmodSync } = await import('node:fs');
  const dir = makeFixtureDir();
  try {
    const ghPath = join(dir, 'gh');
    writeFileSync(ghPath, `#!/usr/bin/env node
const fs = require('node:fs');
const args = process.argv.slice(2);
fs.appendFileSync('calls.jsonl', JSON.stringify(args)+'\\n');
const published = fs.existsSync('published');
if (args[0] === 'release' && args[1] === 'view') {
  console.log(JSON.stringify({isDraft:!published,url:'https://github.com/Living-Proof-Labs/example/releases/tag/v1.0.0'}));
} else if (args[0] === 'release' && args[1] === 'upload') {
  process.exit(0);
} else if (args[0] === 'release' && args[1] === 'edit' && args.includes('--draft=false')) {
  if (!fs.existsSync('edit_failed_once')) {
    fs.writeFileSync('edit_failed_once', '1');
    console.error('HTTP 503: No server is currently available to service your request');
    process.exit(1);
  }
  fs.writeFileSync('published', 'yes');
} else { throw new Error('Unexpected command: '+args); }
`);
    chmodSync(ghPath, 0o755);
    execFileSync(process.execPath, [join(ROOT, '.github/actions/publish-draft-release/publish.mjs')], {
      cwd: dir,
      env: {
        ...process.env,
        PATH: `${dir}:${process.env.PATH}`,
        GH_TOKEN: 'fixture-token',
        PUBLISH_TAG: 'v1.0.0',
        PUBLISH_REPOSITORY: 'Living-Proof-Labs/example',
        PUBLISH_ASSETS: 'dist/SHA256SUMS',
        PUBLISH_VERIFY_DOWNLOAD: 'false',
        PUBLISH_NOTES_APPEND_FILE: '',
        GITHUB_OUTPUT: join(dir, 'output'),
      },
    });
    assert.equal(readFileSync(join(dir, 'output'), 'utf8'), 'release-url=https://github.com/Living-Proof-Labs/example/releases/tag/v1.0.0\n');
    const calls = readFileSync(join(dir, 'calls.jsonl'), 'utf8').trim().split('\n').map(JSON.parse);
    assert.equal(calls.filter(args => args[1] === 'edit').length, 2);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('publishDraftRelease does not re-edit an already-published release when edit fails transiently after publishing', async () => {
  const dir = makeFixtureDir();
  const output = join(dir, 'output');
  const sleeps = [];
  let published = false;
  let editCalls = 0;

  try {
    const result = await publishDraftRelease({
      tag: 'v1.0.0',
      assetsInput: 'dist/SHA256SUMS',
      repository: 'Living-Proof-Labs/example',
      token: 'tok',
      verifyDownload: 'false',
      cwd: dir,
      githubOutputPath: output,
      sleep: async ms => { sleeps.push(ms); },
      gh(args) {
        if (args[1] === 'view') {
          return JSON.stringify({
            isDraft: !published,
            url: 'https://github.com/Living-Proof-Labs/example/releases/tag/v1.0.0',
          });
        }
        if (args[1] === 'upload') return '';
        if (args[1] === 'edit') {
          editCalls += 1;
          if (editCalls === 1) {
            // Simulate GitHub publishing the release before returning a transient 503.
            published = true;
            throw new Error('HTTP 503: Service Unavailable');
          }
          throw new Error('HTTP 422: Release is immutable once published');
        }
        throw new Error(`Unexpected gh call: ${args.join(' ')}`);
      },
    });

    assert.equal(editCalls, 1);
    assert.deepEqual(sleeps, [1000]);
    assert.equal(result.releaseUrl, 'https://github.com/Living-Proof-Labs/example/releases/tag/v1.0.0');
    assert.equal(readFileSync(output, 'utf8'), 'release-url=https://github.com/Living-Proof-Labs/example/releases/tag/v1.0.0\n');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('strict refreshes missing assets on transient upload failure and skips re-edit if already published', async () => {
  const dir = makeFixtureDir();
  const sleeps = [];
  let published = false;
  let uploadCalls = 0;
  let editCalls = 0;
  let paginateFailures = 1;

  try {
    const store = strictFixture(dir, { names: ['SHA256SUMS'] });
    const originalGh = store.gh;
    const result = await publishDraftRelease(strictOptions(dir, store, {
      sleep: async ms => { sleeps.push(ms); },
      gh(args, options) {
        if (args[0] === 'api' && args.includes('--paginate') && paginateFailures-- > 0) {
          throw new Error('HTTP 502: Bad Gateway');
        }
        if (args[1] === 'upload') {
          uploadCalls += 1;
          if (uploadCalls === 1) {
            // Simulate uploading one of the two remaining assets before a transient 503.
            const firstPath = args[3];
            const asset = { id: store.assets.length + 1, name: firstPath.split('/').at(-1), state: 'uploaded' };
            store.assets.push(asset);
            store.bytes.set(asset.id, readFileSync(firstPath));
            throw new Error('HTTP 503: Service Unavailable');
          }
          // Retry must only upload the single remaining missing asset (never re-uploading existing ones).
          const uploadedPaths = args.slice(3, args.indexOf('--repo'));
          assert.equal(uploadedPaths.length, 1);
          return originalGh(args, options);
        }
        if (args[1] === 'edit') {
          editCalls += 1;
          if (editCalls === 1) {
            originalGh(args, options);
            published = true;
            throw new Error('HTTP 504: Gateway Timeout');
          }
          throw new Error('HTTP 422: Release is immutable once published');
        }
        const out = originalGh(args, options);
        if (args[1] === 'view' && published) {
          const parsed = JSON.parse(out);
          parsed.isDraft = false;
          return JSON.stringify(parsed);
        }
        return out;
      },
    }));

    assert.equal(uploadCalls, 2);
    assert.equal(editCalls, 1);
    assert.deepEqual(sleeps, [1000, 1000, 1000]);
    assert.equal(result.releaseUrl, 'https://github.com/Living-Proof-Labs/example/releases/tag/v1.0.0');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('strict fails immediately on 4xx during asset re-download without retrying', async () => {
  const dir = makeFixtureDir();
  const sleeps = [];
  let assetCalls = 0;

  try {
    const store = strictFixture(dir);
    const originalGh = store.gh;
    await assert.rejects(
      () => publishDraftRelease(strictOptions(dir, store, {
        sleep: async ms => { sleeps.push(ms); },
        gh(args, options) {
          if (args[0] === 'api' && !args.includes('--paginate')) {
            assetCalls += 1;
            throw new Error('HTTP 403: Resource not accessible by integration');
          }
          return originalGh(args, options);
        },
      })),
      /HTTP 403/,
    );
    assert.equal(assetCalls, 1);
    assert.deepEqual(sleeps, []);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});


