// SPDX-License-Identifier: Apache-2.0
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { test } from 'node:test';
import { publishDraftRelease, resolveAssets } from '../.github/actions/publish-draft-release/publish.mjs';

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

test('publish-draft-release action.yml pins setup-node by commit SHA', () => {
  const actionYml = readFileSync(join(ROOT, '.github/actions/publish-draft-release/action.yml'), 'utf8');
  assert.match(actionYml, /uses:\s*actions\/setup-node@[0-9a-f]{40}\s+#\s*v4\.4\.0/);
  assert.match(actionYml, /node-version:\s*'24\.22\.3'/);
});
