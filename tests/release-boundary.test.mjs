// SPDX-License-Identifier: Apache-2.0
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { test } from "node:test";
import { SELF_TOOLING_IMAGE, classify, pinOnly } from "../tools/tooling/release-boundary.mjs";

const ROOT = resolve(import.meta.dirname, "..");
const PIN_A =
  "ghcr.io/living-proof-labs/collaboration-guidelines/tooling:v10.0.31@sha256:" +
  "a".repeat(64);
const PIN_B =
  "ghcr.io/living-proof-labs/collaboration-guidelines/tooling:v10.0.32@sha256:" +
  "b".repeat(64);

function runGit(cwd, args) {
  return execFileSync("git", args, {
    cwd,
    encoding: "utf8",
    env: {
      ...process.env,
      GIT_AUTHOR_NAME: "Test",
      GIT_AUTHOR_EMAIL: "test@example.invalid",
      GIT_COMMITTER_NAME: "Test",
      GIT_COMMITTER_EMAIL: "test@example.invalid",
    },
  }).trim();
}

function makeRepo(t) {
  const dir = mkdtempSync(join(tmpdir(), "release-boundary-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  runGit(dir, ["init", "-q", "-b", "main"]);
  mkdirSync(join(dir, ".github/workflows"), { recursive: true });
  writeFileSync(
    join(dir, ".github/workflows/verify.yml"),
    `jobs:\n  verify:\n    container:\n      image: ${PIN_A}\n`,
  );
  writeFileSync(
    join(dir, ".github/workflows/release.yml"),
    `jobs:\n  release-boundary:\n    container:\n      image: ${PIN_A}\n`,
  );
  writeFileSync(join(dir, "README.md"), "initial\n");
  runGit(dir, ["add", "."]);
  runGit(dir, ["commit", "-q", "-m", "chore: initial"]);
  runGit(dir, ["tag", "-a", "v1.0.0", "-m", "v1.0.0"]);
  return dir;
}

function commitChange(dir, branch, files, message) {
  runGit(dir, ["checkout", "-q", "-b", branch, "main"]);
  for (const [rel, content] of Object.entries(files)) {
    writeFileSync(join(dir, rel), content);
  }
  runGit(dir, ["add", ...Object.keys(files)]);
  runGit(dir, ["commit", "-q", "-m", message]);
  runGit(dir, ["checkout", "-q", "main"]);
  runGit(dir, ["merge", "--no-ff", "-q", branch, "-m", message]);
  runGit(dir, ["branch", "-d", branch]);
}

test("no unreleased commits keeps normal release handling", (t) => {
  const dir = makeRepo(t);
  const result = classify({ cwd: dir });
  assert.equal(result.release_needed, true);
  assert.deepEqual(result.commits, []);
});

test("self-tooling pin bump in verify.yml skips a recursive release", (t) => {
  const dir = makeRepo(t);
  const current = readFileSync(join(dir, ".github/workflows/verify.yml"), "utf8");
  commitChange(
    dir,
    "renovate/pin-1",
    { ".github/workflows/verify.yml": current.replace(PIN_A, PIN_B) },
    "chore(deps): update collaboration-guidelines tooling image",
  );
  const result = classify({ cwd: dir });
  assert.equal(result.release_needed, false);
  assert.equal(result.base, "v1.0.0");
  assert.equal(result.commits.length, 1);
});

test("self-tooling pin bumps across both verify.yml and release.yml skip release", (t) => {
  const dir = makeRepo(t);
  commitChange(
    dir,
    "renovate/pin-both",
    {
      ".github/workflows/verify.yml": readFileSync(
        join(dir, ".github/workflows/verify.yml"),
        "utf8",
      ).replace(PIN_A, PIN_B),
      ".github/workflows/release.yml": readFileSync(
        join(dir, ".github/workflows/release.yml"),
        "utf8",
      ).replace(PIN_A, PIN_B),
    },
    "chore(deps): update tooling image",
  );
  assert.equal(classify({ cwd: dir }).release_needed, false);
});

test("any non-pin edit or extra file triggers normal release handling", (t) => {
  const dir = makeRepo(t);
  const verify = readFileSync(join(dir, ".github/workflows/verify.yml"), "utf8");
  commitChange(
    dir,
    "renovate/pin-plus-comment",
    {
      ".github/workflows/verify.yml": verify.replace(PIN_A, PIN_B) + "# comment\n",
    },
    "chore: tweak workflow",
  );
  assert.equal(classify({ cwd: dir }).release_needed, true);

  const dir2 = makeRepo(t);
  commitChange(dir2, "docs/update", { "README.md": "updated\n" }, "docs: update");
  assert.equal(classify({ cwd: dir2 }).release_needed, true);

  const dir3 = makeRepo(t);
  const verify3 = readFileSync(join(dir3, ".github/workflows/verify.yml"), "utf8");
  commitChange(
    dir3,
    "renovate/pin-plus-eof",
    { ".github/workflows/verify.yml": verify3.replace(PIN_A, PIN_B) + "\n" },
    "chore: trailing newline",
  );
  assert.equal(classify({ cwd: dir3 }).release_needed, true);
});

test("pin bump followed by a real commit releases all unreleased changes", (t) => {
  const dir = makeRepo(t);
  const verify = readFileSync(join(dir, ".github/workflows/verify.yml"), "utf8");
  commitChange(
    dir,
    "renovate/pin",
    { ".github/workflows/verify.yml": verify.replace(PIN_A, PIN_B) },
    "chore(deps): bump pin",
  );
  assert.equal(classify({ cwd: dir }).release_needed, false);
  commitChange(dir, "feat/change", { "README.md": "new\n" }, "feat: add change");
  assert.equal(classify({ cwd: dir }).release_needed, true);
});

test("rejects unpinned, non-semver, or identical image replacements", () => {
  assert.equal(
    pinOnly(`image: ${PIN_A}\n`, `image: ${PIN_B}\n`),
    true,
  );
  assert.equal(
    pinOnly(`image: ${PIN_A}\n`, `image: ${PIN_A}\n`),
    false,
  );
  assert.equal(
    pinOnly(
      `image: ${PIN_A}\n`,
      "image: ghcr.io/living-proof-labs/collaboration-guidelines/tooling:latest\n",
    ),
    false,
  );
  assert.equal(
    pinOnly(
      `image: ${PIN_A}\n`,
      `image: ${PIN_B} # extra\n`,
    ),
    false,
  );
});

test("missing tags fail safe to release_needed=true and CLI writes outputs", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "release-boundary-notag-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  runGit(dir, ["init", "-q", "-b", "main"]);
  writeFileSync(join(dir, "README.md"), "hi\n");
  runGit(dir, ["add", "."]);
  runGit(dir, ["commit", "-q", "-m", "init"]);
  assert.equal(classify({ cwd: dir }).release_needed, true);

  const repo = makeRepo(t);
  const verify = readFileSync(join(repo, ".github/workflows/verify.yml"), "utf8");
  commitChange(
    repo,
    "renovate/pin",
    { ".github/workflows/verify.yml": verify.replace(PIN_A, PIN_B) },
    "chore(deps): bump pin",
  );
  const output = join(repo, "github_output");
  const summary = join(repo, "step_summary");
  const cli = spawnSync(
    process.execPath,
    [join(ROOT, "tools/tooling/release-boundary.mjs")],
    {
      cwd: repo,
      encoding: "utf8",
      env: { ...process.env, GITHUB_OUTPUT: output, GITHUB_STEP_SUMMARY: summary },
    },
  );
  assert.equal(cli.status, 0, cli.stderr);
  assert.equal(readFileSync(output, "utf8").trim(), "release-needed=false");
  assert.match(readFileSync(summary, "utf8"), /"release_needed": false/);
});

const BROWSER_DEVELOPMENT_IMAGE =
  /^ghcr\.io\/living-proof-labs\/browser-development:(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)@sha256:[0-9a-f]{64}$/;

test("routine CI workflows pin GHCR images instead of host setup or Docker Hub renovate", () => {
  const verify = readFileSync(join(ROOT, ".github/workflows/verify.yml"), "utf8");
  const verifyJob = verify.split("\n  verify:\n")[1].split("\n  shared-host:\n")[0];
  const verifyImage = verifyJob.match(/image:\s*(\S+)/)?.[1] ?? "";
  assert.match(verifyImage, BROWSER_DEVELOPMENT_IMAGE);
  assert.doesNotMatch(verifyJob, /setup-node|setup-task|issues\/47/);

  const release = readFileSync(join(ROOT, ".github/workflows/release.yml"), "utf8");
  const boundaryJob = release.split("\n  release-boundary:\n")[1].split("\n  release:\n")[0];
  const boundaryImage = boundaryJob.match(/image:\s*(\S+)/)?.[1] ?? "";
  assert.match(boundaryImage, BROWSER_DEVELOPMENT_IMAGE);
  assert.match(release, /needs\.release-boundary\.outputs\.release-needed == 'true'/);

  const manualBuild = readFileSync(join(ROOT, ".github/workflows/manual-build.yml"), "utf8");
  const manualImage = manualBuild.match(/image:\s*(\S+)/)?.[1] ?? "";
  assert.match(manualImage, BROWSER_DEVELOPMENT_IMAGE);

  const renovateImage = readFileSync(join(ROOT, "tools/renovate/image.txt"), "utf8").trim();
  assert.match(renovateImage, /^ghcr\.io\/renovatebot\/renovate:\d+\.\d+\.\d+@sha256:[0-9a-f]{64}$/);
});
