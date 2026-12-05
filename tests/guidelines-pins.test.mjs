// SPDX-License-Identifier: Apache-2.0
// collaboration-guidelines bumps move every consumer pin together and keep the release interface.
// Proposed by Vera in the capability-verifier#72 review (guidelines bump checklist items 2, 3 and 6).
// Offline: the shared release interface is recorded here and checked against the workflow call
// when this repo has one. LIVINGPROOF_NETWORK=1 also compares them with the pinned tag.

import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { GUIDELINES_REPO as REPO, RELEASE_TAG as TAG, guidelinesPreset } from "./helpers/guidelines-preset.mjs";

function usesRe() {
  return /^\s+uses:\s*Living-Proof-Labs\/collaboration-guidelines\/\.github\/workflows\/([\w.-]+\.ya?ml)@(\S+)\s*$/gm;
}
const SHARED_RELEASE_INPUTS = new Set(["dry-run", "draft-release"]);
const SHARED_RELEASE_OUTPUTS = new Set([
  "draft-created",
  "published",
  "version",
  "git-tag",
  "release-url",
]);

function root() {
  let dir = dirname(fileURLToPath(import.meta.url));
  for (;;) {
    if (existsSync(join(dir, "renovate.json"))) return dir;
    const parent = dirname(dir);
    if (parent === dir) throw new Error("could not find the repository root (renovate.json)");
    dir = parent;
  }
}

const ROOT = root();

function workflowPath() {
  for (const name of [".github/workflows/verify.yml", ".github/workflows/release.yml"]) {
    const path = join(ROOT, name);
    if (existsSync(path) && usesRe().test(readFileSync(path, "utf8"))) return path;
  }
  return null;
}

function guidelineCalls(text = null) {
  const path = workflowPath();
  if (text == null) {
    if (path == null) return {};
    text = readFileSync(path, "utf8");
  }
  const calls = {};
  for (const match of text.matchAll(usesRe())) {
    const before = text.slice(0, match.index);
    const headers = [...before.matchAll(/^  ([A-Za-z0-9_-]+):\s*$/gm)].map((m) => m[1]);
    assert.ok(headers.length, "expected a job name above the guidelines workflow call");
    calls[headers.at(-1)] = { file: match[1], ref: match[2] };
  }
  return calls;
}

function pinnedVersions(text = null, config = null) {
  const current = config ?? JSON.parse(readFileSync(join(ROOT, "renovate.json"), "utf8"));
  const refs = new Set([guidelinesPreset(current).tag]);
  if (text != null || workflowPath() != null) {
    for (const call of Object.values(guidelineCalls(text))) refs.add(call.ref);
  }
  return refs;
}

function jobBlock(text, job) {
  const start = text.search(new RegExp(`^  ${job}:\\n`, "m"));
  assert.ok(start >= 0, `job ${job} not found`);
  const after = start + `  ${job}:\n`.length;
  const later = text.slice(after).match(/^  [A-Za-z0-9_-]+:\s*$/m);
  const end = later ? after + later.index : text.length;
  return text.slice(start, end);
}

function mapping(block, key, indent = 4) {
  const pad = " ".repeat(indent);
  const inner = " ".repeat(indent + 2);
  const found = block.match(new RegExp(`^${pad}${key}:\\n((?:${inner}.*\\n)*)`, "m"));
  if (!found) return {};
  const out = {};
  for (const row of found[1].matchAll(new RegExp(`^${inner}([A-Za-z0-9_-]+):\\s*(\\S+)`, "gm"))) {
    out[row[1]] = row[2];
  }
  return out;
}

function workflowCallKeys(shared, section) {
  const call = shared.match(/^  workflow_call:\n((?:    .*\n)+)/m);
  assert.ok(call, "expected a workflow_call interface");
  const found = call[1].match(new RegExp(`^    ${section}:\\n((?:      .*\\n)+)`, "m"));
  if (!found) return new Set();
  return new Set([...found[1].matchAll(/^      ([A-Za-z0-9_-]+):/gm)].map((m) => m[1]));
}

const hasCall = workflowPath() != null;
const skipCall = hasCall ? false : "this repository has no guidelines workflow call";
const skipNetwork = process.env.LIVINGPROOF_NETWORK
  ? skipCall
  : "set LIVINGPROOF_NETWORK=1";

test("recognizes one released baseline or supported batching preset", () => {
  const prefix = `github>${REPO}:`;
  const baseline = `${prefix}renovate-preset#v9.21.0`;
  const roots = `${prefix}renovate-batching/roots#v9.21.0`;
  assert.deepEqual(guidelinesPreset({ extends: ["config:recommended", baseline] }), { lane: null, tag: "v9.21.0" });
  for (const other of [`github>${REPO}-examples//renovate-preset#v9.21.0`, `github>other/${REPO.split("/")[1]}#v9.21.0`]) {
    assert.equal(guidelinesPreset({ extends: [roots, other] }).tag, "v9.21.0");
  }
  for (const lane of ["roots", "consumers", "image", "leaves"]) {
    assert.deepEqual(guidelinesPreset({ extends: [`${prefix}renovate-batching/${lane}#v9.21.0`] }), { lane, tag: "v9.21.0" });
  }
  const repo = `github>${REPO}`;
  const alternateRefs = [
    `${repo}//renovate-preset#v9.21.0`,
    `${repo}#v9.21.0`,
    repo,
    `local>${REPO}:renovate-preset#v9.21.0`,
    `${REPO}:renovate-preset#v9.21.0`,
  ];
  const aliases = alternateRefs.flatMap(ref => [ref, ref.toLowerCase()]);
  for (const extendsList of [[], [baseline, roots], [roots, roots], [roots, roots.toLowerCase()],
    ...aliases.map(ref => [roots, ref])]) {
    assert.throws(() => guidelinesPreset({ extends: extendsList }), /expected one/);
  }
  for (const ref of [
    roots.replace("roots", "other"), roots.replace("v9.21.0", "main"),
    roots.replace("v9.21.0", "a".repeat(40)), roots.replace("v9.21.0", "v9.21"),
    roots.replace("v9.21.0", "v09.21.0"), roots.replace("v9.21.0", "v9.21.0-rc.1"),
    `${roots}\n`, ...aliases,
  ]) {
    assert.throws(() => guidelinesPreset({ extends: [ref] }), /full vX.Y.Z release tag/);
  }
});

test("every guidelines pin is a full release tag", () => {
  const refs = pinnedVersions();
  for (const ref of refs) {
    assert.match(ref, TAG, `${ref} is not a full vX.Y.Z release tag`);
  }
});

test("workflow call and renovate preset name one guidelines release", () => {
  // A partial bump (one pin moved, the other left behind) fails here.
  // Repos that only pin the preset still need exactly one release tag.
  const refs = pinnedVersions();
  assert.equal(refs.size, 1, [...refs].sort().join(", "));
});

test("mismatched pins are reported", { skip: skipCall }, () => {
  const text = readFileSync(workflowPath(), "utf8");
  const mutated = text.replace(usesRe(), (whole, file, ref) => whole.replace(ref, "v2.2.0"));
  const preset = { extends: [`github>${REPO}:renovate-preset#v9.2.0`] };
  assert.equal(pinnedVersions(mutated, preset).size, 2);
});

test("release call uses only the shared interface", { skip: skipCall }, () => {
  const text = readFileSync(workflowPath(), "utf8");
  const calls = guidelineCalls(text);
  assert.ok(Object.keys(calls).length, "expected a job that uses the shared semantic-release workflow");
  for (const [name, match] of Object.entries(calls)) {
    assert.equal(match.file, "semantic-release.yml");
    const block = jobBlock(text, name);
    const withKeys = new Set(Object.keys(mapping(block, "with")));
    for (const key of withKeys) assert.ok(SHARED_RELEASE_INPUTS.has(key), key);
    assert.equal(mapping(block, "permissions").contents, "write");
    const used = new Set(
      [...text.matchAll(new RegExp(`needs\\.${name}\\.outputs\\.([\\w-]+)`, "g"))].map((m) => m[1]),
    );
    for (const key of used) {
      assert.ok(SHARED_RELEASE_OUTPUTS.has(key), `unexpected output ${key}`);
    }
  }
});

test("an unknown release output is reported", { skip: skipCall }, () => {
  const text = readFileSync(workflowPath(), "utf8");
  const mutated = text.includes("needs.release.outputs")
    ? `${text}\n# needs.release.outputs.tag\n`
    : text.replace("permissions:", "needs.release.outputs.tag: placeholder\n  permissions:");
  const found = new Set([...mutated.matchAll(/needs\.release\.outputs\.([\w-]+)/g)].map((m) => m[1]));
  assert.ok(found.has("tag"));
  assert.ok(found.has("tag") && !SHARED_RELEASE_OUTPUTS.has("tag"));
});

test("recorded interface matches the pinned shared workflow", { skip: skipNetwork }, async () => {
  const refs = new Set(Object.values(guidelineCalls()).map((call) => call.ref));
  assert.equal(refs.size, 1);
  const [ref] = refs;
  const url = `https://raw.githubusercontent.com/${REPO}/${ref}/.github/workflows/semantic-release.yml`;
  const response = await fetch(url);
  assert.ok(response.ok, `${url} -> ${response.status}`);
  const shared = await response.text();
  assert.deepEqual([...workflowCallKeys(shared, "inputs")].sort(), [...SHARED_RELEASE_INPUTS].sort());
  assert.deepEqual([...workflowCallKeys(shared, "outputs")].sort(), [...SHARED_RELEASE_OUTPUTS].sort());
});
