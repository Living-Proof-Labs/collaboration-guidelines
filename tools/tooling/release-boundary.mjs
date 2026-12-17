// SPDX-License-Identifier: Apache-2.0
// Keep a self-tooling container image pin bump from cutting a release (#276).
// Each release publishes a new collaboration-guidelines/tooling image, and
// Renovate updates the pinned image digest in CI workflows. That bump changes
// nothing downstream consumers install, so releasing for it would loop.

import { execFileSync } from "node:child_process";
import { appendFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const SELF_TOOLING_PIN_FILES = new Set([
  ".github/workflows/verify.yml",
  ".github/workflows/release.yml",
]);

export const SELF_TOOLING_IMAGE =
  /^ghcr\.io\/living-proof-labs\/collaboration-guidelines\/tooling:v(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)@sha256:[0-9a-f]{64}$/;

const SELF_TOOLING_IMAGE_INLINE =
  /ghcr\.io\/living-proof-labs\/collaboration-guidelines\/tooling:v(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)@sha256:[0-9a-f]{64}/g;

function git(args, cwd) {
  return execFileSync("git", args, { cwd, encoding: "utf8" }).trimEnd();
}

function gitShow(revSpec, cwd) {
  return execFileSync("git", ["show", revSpec], { cwd, encoding: "utf8" });
}

export function pinOnly(before, after) {
  const oldLines = before.split("\n");
  const newLines = after.split("\n");
  if (oldLines.length !== newLines.length) return false;
  let changed = 0;
  for (let i = 0; i < oldLines.length; i += 1) {
    if (oldLines[i] === newLines[i]) continue;
    const oldMatches = oldLines[i].match(SELF_TOOLING_IMAGE_INLINE) ?? [];
    const newMatches = newLines[i].match(SELF_TOOLING_IMAGE_INLINE) ?? [];
    if (oldMatches.length !== 1 || newMatches.length !== 1) return false;
    if (!SELF_TOOLING_IMAGE.test(oldMatches[0]) || !SELF_TOOLING_IMAGE.test(newMatches[0])) {
      return false;
    }
    if (oldMatches[0] === newMatches[0]) return false;
    if (oldLines[i].replace(oldMatches[0], newMatches[0]) !== newLines[i]) {
      return false;
    }
    changed += 1;
  }
  return changed > 0;
}

export function classify({ head = "HEAD", cwd = process.cwd() } = {}) {
  const result = { head, release_needed: true };
  try {
    result.head = git(["rev-parse", head], cwd);
    const base = git(["describe", "--tags", "--abbrev=0", "--match", "v[0-9]*", head], cwd);
    result.base = base;
    const revList = git(["rev-list", "--first-parent", `${base}..${head}`], cwd);
    const commits = revList ? revList.split("\n").filter(Boolean) : [];
    result.commits = commits;
    if (!commits.length) {
      result.reason = "No unreleased commits; retain semantic-release's no-op or tag-recovery handling.";
      return result;
    }
    for (const commit of commits) {
      const parent = git(["rev-parse", `${commit}^1`], cwd);
      const pathsRaw = git(["diff", "--name-only", parent, commit], cwd);
      const paths = pathsRaw ? pathsRaw.split("\n").filter(Boolean) : [];
      if (!paths.length || paths.some((p) => !SELF_TOOLING_PIN_FILES.has(p))) {
        result.reason = "Unreleased changes extend beyond self-tooling container image pins.";
        return result;
      }
      for (const path of paths) {
        const before = gitShow(`${parent}:${path}`, cwd);
        const after = gitShow(`${commit}:${path}`, cwd);
        if (!pinOnly(before, after)) {
          result.reason = `Changes in ${path} extend beyond the self-tooling container image pin.`;
          return result;
        }
      }
    }
    result.release_needed = false;
    result.reason = "Only the self-tooling container image pin changed.";
  } catch {
    result.reason = "History unavailable; retain normal release handling.";
  }
  return result;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const result = classify({ head: process.argv[2] ?? "HEAD" });
  console.log(JSON.stringify(result, null, 2));
  if (process.env.GITHUB_OUTPUT) {
    appendFileSync(process.env.GITHUB_OUTPUT, `release-needed=${result.release_needed}\n`);
  }
  if (process.env.GITHUB_STEP_SUMMARY) {
    appendFileSync(
      process.env.GITHUB_STEP_SUMMARY,
      `## Release boundary\n\`\`\`json\n${JSON.stringify(result, null, 2)}\n\`\`\`\n`,
    );
  }
}
