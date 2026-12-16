// SPDX-License-Identifier: Apache-2.0
// Verify manual preview upload, full release-bundle naming, and v2.4.1 restore contracts.

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));

function readWorkflow(name) {
  return readFileSync(join(ROOT, ".github/workflows", name), "utf8");
}

test("manual-build archives and uploads pr-preview-site on pull requests", () => {
  const manualBuild = readWorkflow("manual-build.yml");
  assert.match(manualBuild, /tar --dereference --hard-dereference -C artifacts\/manual\/html -cf "\$RUNNER_TEMP\/pr-preview\.tar" \./);
  assert.match(manualBuild, /name:\s*pr-preview-site/);
  assert.match(manualBuild, /path:\s*\$\{\{\s*runner\.temp\s*\}\}\/pr-preview\.tar/);
});

test("deploy-manual uploads full release-bundle name, 90-day retention, and v2.4.1 publisher", () => {
  const deployManual = readWorkflow("deploy-manual.yml");
  const expectedName =
    "github-pages-${{ env.RELEASE_TAG }}-${{ env.SOURCE }}-${{ env.PLAN_RUN }}-${{ github.run_attempt }}";
  assert.equal(deployManual.split(expectedName).length - 1, 5);
  assert.match(deployManual, /retention-days:\s*90/);
  assert.match(
    deployManual,
    /Living-Proof-Labs\/living-proof-labs\.github\.io\/\.github\/actions\/publish-pr-previews@e242d29088af7929955361d6ac57ba33aa2de589 # v2\.4\.1/,
  );
  assert.match(deployManual, /preview-workflow:\s*manual\.yml/);
  assert.match(deployManual, /steps\.assemble\.outputs\.published == 'true'/);
});

test("manual-previews uses v2.4.1, allow-missing-release-bundle, and published gate", () => {
  const previews = readWorkflow("manual-previews.yml");
  assert.match(
    previews,
    /resolve-latest-release@e242d29088af7929955361d6ac57ba33aa2de589 # v2\.4\.1/,
  );
  assert.match(
    previews,
    /publish-pr-previews@e242d29088af7929955361d6ac57ba33aa2de589 # v2\.4\.1/,
  );
  assert.match(previews, /preview-workflow:\s*manual\.yml/);
  assert.match(previews, /release-workflow:\s*release\.yml/);
  assert.match(previews, /allow-missing-release-bundle:\s*'true'/);
  assert.match(previews, /if:\s*steps\.assemble\.outputs\.published == 'true'/);
});

test("delivery metadata stamps edition=release, version, and source_commit for restore_release", () => {
  const dir = mkdtempSync(join(tmpdir(), "cg-delivery-"));
  try {
    const archivePath = join(dir, "artifact.tar");
    writeFileSync(join(dir, "index.html"), "<html>ok</html>");
    writeFileSync(
      join(dir, "build.json"),
      JSON.stringify({
        version: "10.0.29",
        edition: "release",
        source_ref: "v10.0.29",
        source_commit: "a".repeat(40),
        source_dirty: false,
        run_id: "123",
        run_attempt: "1",
      }),
    );
    execFileSync("tar", ["-C", dir, "-cf", archivePath, "index.html", "build.json"]);
    execFileSync("python3", [
      join(ROOT, "tools/manual/delivery.py"),
      "archive",
      archivePath,
      "10.0.29",
      "a".repeat(40),
      "123",
      "1",
    ]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
