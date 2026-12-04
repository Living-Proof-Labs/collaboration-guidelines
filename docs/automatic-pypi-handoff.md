<!-- SPDX-License-Identifier: Apache-2.0 -->

# Queue PyPI publication after a verified GitHub release

[The PyPI rollout](https://github.com/Living-Proof-Labs/collaboration-guidelines/issues/27)
uses the original tested wheel and source archive. GitHub Releases remains
independent of PyPI. The release workflow queues a separate workflow; it does
not wait for it, rebuild distributions, or report that PyPI succeeded.

GitHub's [repository token documentation](https://docs.github.com/en/actions/concepts/security/github_token)
explicitly allows `workflow_dispatch` to trigger new runs when invoked with the
built-in token. A release event produced by that token is not such a trigger.
The [workflow dispatch API](https://docs.github.com/en/rest/actions/workflows?apiVersion=2026-03-10#create-a-workflow-dispatch-event)
requires Actions write permission and returns the receiver run ID. Do not add
a personal token, a broad `workflow_run` listener, or reusable workflow identity
to the PyPI publication path.

## Add the sender to the existing release workflow

Only adopt from a reviewed, published immutable version of each shared action.
Do not use a branch, prerelease, or this example's placeholder. Merge each
consumer's receiver and sender together after checking the exact Trusted
Publisher registration. No runtime flag or manual approval is needed for
normal, successful releases.

The caller's existing release job must build and test the distributions,
publish the strict immutable GitHub release, and verify anonymous downloads
before exporting `tag` and `source-sha`. The tag must come from that release
job, not an event input. Do not point a required check or any downstream
GitHub release step at the dispatch job. Prefer this isolated, checkout-free
job at the end of the release workflow:

```yaml
queue-pypi:
  needs: publish-release
  if: >-
    github.repository == 'Living-Proof-Labs/replace-with-consumer' &&
    github.ref == 'refs/heads/main' && github.ref_protected &&
    (github.event_name == 'push' ||
     (github.event_name == 'workflow_run' &&
      github.event.action == 'completed' &&
      github.event.workflow_run.path == '.github/workflows/verify.yml' &&
      github.event.workflow_run.event == 'push' &&
      github.event.workflow_run.conclusion == 'success' &&
      github.event.workflow_run.head_branch == 'main' &&
      github.event.workflow_run.head_repository.full_name == github.repository &&
      github.event.workflow_run.head_sha ==
      needs.publish-release.outputs.source-sha)) &&
    needs.publish-release.result == 'success' &&
    needs.publish-release.outputs.tag != ''
  runs-on: ubuntu-24.04
  timeout-minutes: 5
  continue-on-error: true
  permissions:
    actions: write
    contents: read
  concurrency:
    group: queue-pypi-${{ needs.publish-release.outputs.tag }}
    cancel-in-progress: false
  steps:
    - uses: Living-Proof-Labs/collaboration-guidelines/.github/actions/dispatch-pypi@RELEASE_TAG
      with:
        tag: ${{ needs.publish-release.outputs.tag }}
        source-sha: ${{ needs.publish-release.outputs.source-sha }}
```

At runtime the action accepts an ordinary protected-main push, or an existing
release workflow whose event is the successful completion of the same
repository's main-push `verify.yml` for the exact source commit. The latter
must itself already gate release jobs on that narrow event. It does not add
that event to any workflow. The action reads the platform event and verifies
the public, non-fork repository, default branch, source commit and immutable
stable tag before making one dispatch. It rechecks current public visibility
with GitHub rather than trusting only the original event. It reports the
receiver run URL. A GitHub handoff error remains visible in the queue step;
it cannot undo publication or change required verification. The action retries
each read-only GitHub GET up to three times (after 1, 2 and 4 seconds) when
GitHub answers with a 5xx. It never retries a 4xx, a transport failure or the
dispatch POST.

### Do not let an unrelated job block the dispatch

By default a Verify completion must itself be successful. That also drops a
published release when a job that has nothing to do with the release fails
afterwards, for example a docs deploy refused because `main` moved (the
`livingproof-common` v1.0.69 run). Set the optional `required-jobs` input to the
exact names of the jobs that built and published the release:

```yaml
    - uses: Living-Proof-Labs/collaboration-guidelines/.github/actions/dispatch-pypi@RELEASE_TAG
      with:
        tag: ${{ needs.publish-release.outputs.tag }}
        source-sha: ${{ needs.publish-release.outputs.source-sha }}
        required-jobs: release / release,publish
```

With it, the same-repository main-push `verify.yml` run may conclude `success` or
`failure` (never `cancelled` or `skipped`). The action asks GitHub for that exact
run attempt and its complete job list, and each named job must have succeeded
exactly once, in that attempt, for the release commit. Every other check is
unchanged: the actor and repository, protected main, the exact source commit,
the immutable stable tag, the existing-run guard and the receiver's own checks.
The input applies only to a `workflow_run` Verify completion with
`source-event: standard`; an ordinary main push ignores it. Leaving it empty keeps
today's behaviour. The caller's own `if` must also accept a failed Verify run
(`conclusion` of `success` or `failure`) before the action runs. Adopt it by
repinning to a release that has the input; a consumer that does not set it is
unaffected.

Each name must match the job name exactly as GitHub reports it for a real run
of the consumer's Verify workflow, case included. A job that calls a reusable
workflow is reported as `caller / job`, for example `release / release`, not
`release`, and a matrix job as `build (amd64)`, not `build`. A name that does
not match any job never dispatches. Copy the names from a real run's job list.

The input is a comma-separated list, so it has limits, and a list that breaks
any of them refuses the dispatch before any request to GitHub:

- At most 20 names, and no name repeated.
- Each name is 1 to 100 characters long after the spaces around it are trimmed,
  and contains no control characters.
- A name cannot contain a comma, because a comma ends the name. A job whose
  reported name has one, such as a multi-value matrix cell like
  `build (amd64, ubuntu-24.04)`, cannot be required. Name a different job that
  proves the release, or give the job its own `name:` without a comma.

A receiver that is not updated to the same rule refuses the dispatch: it fails
closed. Without the input a receiver requires the original Verify run to have
concluded `success`, so a failed run's dispatch is refused there and the
release does not reach the index. Update the sender and the receiver together:
the receiver reads the same original attempt's job list from GitHub and checks
the same named jobs, as in the receiver steps below.

Use the per-release concurrency key so repeat senders do not overlap for the
same release. Do not serialize different releases in one global concurrency
group: GitHub can replace a group's pending run. The sender looks for a
matching bot-dispatched run before posting. Run listings are not an atomic
idempotency key. If the POST is interrupted, the action does not retry it.
Look for the exact run in GitHub before retrying the sender, and never retry
the sender to repair a failed receiver.

## Split release and publication workflows

For a repository whose protected release is a separate terminal workflow,
use `source-event: split-release` in a dedicated
`.github/workflows/dispatch-pypi.yml` relay. Trigger it only on the named
release workflow completing on main. The action authenticates the platform
event's exact same-repository `.github/workflows/release.yml` attempt (which
itself must run from the successful same-repository native Verify event).
A successful `assemble` job in that attempt must have published the immutable
release during its execution. An overall failure is acceptable only when the
verified release assembly still succeeded, for example when optional docs fail.
Cancellation, incomplete job listings, and other workflow identities refuse.

Keep a separate read-only relay job that proves the original Verify attempt,
release identity, and package eligibility before the checkout-free queue job.
Give only that queue job Actions write access. The receiver must independently
recheck the canonical relay and original release and verification attempts.
Seal their run IDs and attempt numbers in the protected run titles; do not look
up the latest retry, trust a caller-entered tag, or hold the publisher open
while waiting for another workflow. No additional credentials are needed.

## Keep authentication in the receiver

The target is always the same package repository, on `main`, in
`.github/workflows/publish-pypi.yml`. Keep the existing Trusted Publisher
identity: package repository, `publish-pypi.yml`, environment `pypi` with
deployments restricted to protected main. Do not ever grant the sender
`id-token: write` or the receiver's publication job `actions: write`.
Define the receiver's entry point and deterministic run title:

```yaml
run-name: PyPI ${{ inputs.release_tag }} @ ${{ inputs.source_sha }}
on:
  workflow_dispatch:
    inputs:
      release_tag:
        required: true
        type: string
      source_sha:
        required: true
        type: string
      release_run_id:
        required: true
        type: string
permissions: {}
```

Gate the receiver on its exact repository, `github-actions[bot]`, protected
`main` and `workflow_dispatch`. Inputs select what to verify; they are not
proof. In the read-only preparation job:

1. Check exact tag, SHA and run ID syntax. Authenticate the run from the same
   repository against the consumer's known release workflow and exact source
   SHA, with the correct same-repository main event and successful verification
   and publication jobs. Check job success rather than requiring an already
   completed workflow: dispatch is part of that run. For a `workflow_run`
   consumer, verify the original main-push run at the release SHA: it concluded
   `success`, or, when the sender sets `required-jobs`, it may have concluded
   `failure` as long as each of those jobs succeeded exactly once in that exact
   attempt for the release commit.
2. Resolve the tag to that commit and confirm it is an ancestor of protected
   main. Require a public immutable non-prerelease GitHub release. Download the
   exact expected wheel(s), source archive and checksum manifest. Validate the
   same release's asset digests, checksums, package names and version. Authenticate
   checked-in or embedded source identity when the package supplies it.
3. Test those files as specified by the consumer, including clean wheel and
   source installs. Stage only those reverified files and compute a checksum
   output from them. Only the separate `pypi` environment job with
   `id-token: write` can upload them. Put the
   [shared guard and the direct PyPA publisher](pypi-publication.md) in
   adjacent steps there.

## Recover the same immutable release

Inspect the receiver run and its exact wheel and source hashes. Compare them
against the version's [PyPI JSON metadata](https://docs.pypi.org/api/json/).
Treat an API or connectivity error as unknown, not as no files.

- If the version has no files, fix the verified cause (for example the
  Trusted Publisher tuple), then rerun the existing receiver run with its
  original tag, SHA and release run ID if its workflow definition is correct.
  If the failure was in the workflow definition itself, use a reviewed
  recovery path rather than rerunning that unchanged definition. Re-download
  and verify the same immutable files. Do not rerun the build, create another
  GitHub release, or move its tag.
- If the complete expected file set is already public with exact hashes,
  verify the public installs and record success. Don't upload again.
- If only some expected files are public with exact hashes, stop before
  replaying the ordinary full upload. Use a reviewed recovery path that
  verifies the existing files and publishes only the missing original
  files. Do not blind-skip existing files. If any hash is wrong or the
  version contains an unexpected file, stop and investigate.

To exercise the sender without any dispatch or upload, run
`node --test tests/dispatch-pypi.test.mjs`. All REST requests in that test
are mocks. Local tests do not prove the actual repository registration or
hosted handoff.

## Bind an ordinary main push to its originating attempt

Opt in with `source-event: push-attempt` when the release and assembly jobs
belong to the sending main push. Declare the additional required string input
`release_run_attempt` on the receiver. Use this exact receiver run name so the
sender can recognize repeat requests for the same run and attempt:

```yaml
run-name: >-
  PyPI ${{ inputs.release_tag }} @ ${{ inputs.source_sha }}
  (${{ inputs.release_run_id }}:${{ inputs.release_run_attempt }})
```

Authenticate the producer and its required jobs through
`actions/runs/{release_run_id}/attempts/{release_run_attempt}` and its jobs
endpoint. Check the returned run ID, attempt, and release SHA before staging.
A later rerun has a different attempt and cannot supply evidence for the
earlier request. Existing receivers retain their three inputs and run name
when their senders keep the default mode.

## Bind a release assembled by docs.yml to its originating attempt

When protected `.github/workflows/docs.yml` assembles and publishes a release
after a successful main-push Verify run, opt in with
`source-event: verify-attempt`. Keep the queue job dependent on successful
assembly. The sender confirms the exact Verify run and attempt from the
`workflow_run` event against GitHub, including the source SHA. That run
authorizes assembly; it does not identify the assembly attempt.

Use the same four receiver inputs and run name as `push-attempt`.
`release_run_id` and `release_run_attempt` identify the running **docs.yml**
attempt, not the upstream Verify run. Independently prove the exact docs.yml
attempt and its successful assembly jobs as well as the original Verify
attempt. Never resolve either run to its latest retry.

## Authenticate robot releases that use a split workflow

Robots that already run native `Test` from `.github/workflows/test.yml` can
use the shared `split-pypi-proof` action on both sides of the
`split-release` dispatch. The Test workflow's **Robot verification gate**
must cover the required native checks. Keep the terminal Release workflow at
`.github/workflows/release.yml` and its artifact publication job named
`assemble`. Seal the upstream identifiers in the two run names:

```yaml
# .github/workflows/release.yml
run-name: >-
  PyPI release ${{ github.event.workflow_run.head_sha }}
  (Test ${{ github.event.workflow_run.id }}:${{
  github.event.workflow_run.run_attempt }})
# .github/workflows/dispatch-pypi.yml
run-name: >-
  PyPI relay ${{ github.event.workflow_run.head_sha }}
  (Release ${{ github.event.workflow_run.id }}:${{
  github.event.workflow_run.run_attempt }})
```

Pin a reviewed, published version of the action. Both calls need a full
checkout at the protected workflow commit, including tags. They use only
Actions and Contents read permissions:

- In the relay's separate read-only job, set `mode: discover` and
  `distribution` to the canonical Python distribution name. The action reads
  the Release run and attempt from the GitHub event, not caller inputs. An
  unenrolled source or skipped assembly produces no tag. Pass its `tag` and
  `source-sha` outputs to the existing checkout-free `split-release` sender
  only when a tag was returned.
- In the bot-dispatched receiver's read-only job, set `mode: stage`, the same
  `distribution`, `tag: ${{ inputs.release_tag }}`,
  `source-sha: ${{ inputs.source_sha }}`, and
  `relay-run-id: ${{ inputs.release_run_id }}`. The action reads relay
  attempt 1, whose event and title are unchanged by a retry, then independently
  checks the exact Release and original Test attempts. Never look up the
  latest attempt to supply evidence for an earlier request.

This interface accepts an immutable release with exactly one universal wheel,
one source archive, and their `SHA256SUMS`. The package names must match the
reviewed distribution and release version; a package and its source archive
must use the same normalized distribution name. Each asset is limited to
16 MiB. The receiver downloads the originals anonymously and checks the GitHub
asset digests and checksum manifest. It stages only the wheel and source archive
in a new `pypi-dist/` directory. Additional release assets and platform wheels
are outside this interface.

Keep dependency and clean-install tests local to the robot; the proof action
does not build, install, or publish anything. After testing the original
archives, seal their digests for the isolated PyPI job. Use the shared metadata
check in preparation and the verification guard immediately before the direct
PyPA publisher.
Do not enable publication until the exact Trusted Publisher tuple is registered.
