// SPDX-License-Identifier: Apache-2.0
// Verify manual preview upload, full release-bundle naming, and restore contracts.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));

function readWorkflow(name) {
  return readFileSync(join(ROOT, ".github/workflows", name), "utf8");
}

function actionPin(workflow, action) {
  const uses = workflow.split("\n").find(line =>
    line.trimStart().startsWith("uses: Living-Proof-Labs/living-proof-labs.github.io/.github/actions/" + action + "@"),
  );
  const pin = uses?.match(/@([a-f0-9]{40})\s*(?:#.*)?$/)?.[1];
  assert.ok(pin, action + " must use a full commit SHA");
  return pin;
}

test("manual-build archives and uploads pr-preview-site on pull requests", () => {
  const manualBuild = readWorkflow("manual-build.yml");
  assert.match(manualBuild, /tar --dereference --hard-dereference -C artifacts\/manual\/html -cf "\$RUNNER_TEMP\/pr-preview\.tar" \./);
  assert.match(manualBuild, /name:\s*pr-preview-site/);
  assert.match(manualBuild, /path:\s*\$\{\{\s*runner\.temp\s*\}\}\/pr-preview\.tar/);
});

test("deploy-manual uploads full release-bundle name, 90-day retention, and publisher", () => {
  const deployManual = readWorkflow("deploy-manual.yml");
  const expectedName =
    "github-pages-${{ env.RELEASE_TAG }}-${{ env.SOURCE }}-${{ env.PLAN_RUN }}-${{ github.run_attempt }}";
  assert.equal(deployManual.split(expectedName).length - 1, 5);
  assert.match(deployManual, /retention-days:\s*90/);
  actionPin(deployManual, "publish-pr-previews");
  assert.match(deployManual, /preview-workflow:\s*manual\.yml/);
  assert.match(deployManual, /steps\.assemble\.outputs\.published == 'true'/);
});

test("manual-previews uses v2.4.2, fork-PR guard, allow-missing-release-bundle, and published gate", () => {
  const previews = readWorkflow("manual-previews.yml");
  const publishedPin = actionPin(readWorkflow("deploy-manual.yml"), "publish-pr-previews");
  const jobMatch = previews.match(/^  publish-previews:\r?\n([\s\S]*?)^    steps:\s*$/m);
  assert.ok(jobMatch);
  const ifMatch = jobMatch[1].match(/^    if:\s*>-\r?\n((?:      (?!#).*\r?\n)+)/m);
  assert.ok(ifMatch);
  assert.equal(
    ifMatch[1].trim().replace(/\s+/g, " "),
    "github.repository == 'Living-Proof-Labs/collaboration-guidelines' && " +
      "github.event.workflow_run.event == 'pull_request' && " +
      "github.event.workflow_run.head_repository.full_name == github.repository",
  );
  assert.equal(actionPin(readWorkflow("deploy-manual.yml"), "deploy-pages"), publishedPin);
  assert.equal(actionPin(previews, "resolve-latest-release"), publishedPin);
  assert.equal(actionPin(previews, "build-manual"), publishedPin);
  assert.equal(actionPin(previews, "publish-pr-previews"), publishedPin);
  assert.equal(actionPin(previews, "deploy-pages"), publishedPin);
  assert.match(previews, /preview-workflow:\s*manual\.yml/);
  assert.match(previews, /main-dir:\s*artifacts\/manual\/html/);
  assert.doesNotMatch(previews, /release-workflow:/);
  assert.match(previews, /steps\.assemble\.outputs\.published == 'true'/);
});

test("delivery and build metadata stamp edition=release, version, and source_commit for restore_release", () => {
  const delivery = readFileSync(join(ROOT, "tools/manual/delivery.py"), "utf8");
  const build = readFileSync(join(ROOT, "tools/manual/build.py"), "utf8");
  assert.match(delivery, /return "release"/);
  assert.match(delivery, /"edition": kind/);
  assert.match(delivery, /"source_commit": commit/);
  assert.match(build, /kind = edition\(version\)/);
  assert.match(build, /'source_commit': commit/);
  assert.match(build, /'version': version, 'edition': kind/);
});
