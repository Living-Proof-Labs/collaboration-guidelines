<!-- SPDX-License-Identifier: Apache-2.0 -->

# Guidelines tooling image

The release pipeline publishes `ghcr.io/living-proof-labs/collaboration-guidelines/tooling`
with immutable guidelines version tags. It does not publish `latest`.

## Publication and evidence

The verification workflow builds native Linux amd64 and arm64 candidates. Each
candidate runs `task verify` inside the image before its exact image archive and
checksum are retained. Docker builds deliberately run on hosts with a daemon;
they cannot run inside the tooling container they are producing.

After verification and a successful semantic release, the publication job loads
those archives without rebuilding. It validates their checksums, architecture
and source revision before pushing either image. It rejects existing version
or architecture tags and fails closed on registry errors. The existing Actions
token has job-scoped Packages write and Contents write access; no GitHub App
credential is used or changed.

The job combines both images into a multiarchitecture index. The release receives
`tooling-index.json` and `tooling-image.json`, including the index digest, source
revision and complete `tag@sha256:...` reference. Index child digests must agree
with both published architecture tags. Candidate archives expire after
seven days. Registry package visibility must be verified before public consumers
adopt the reference; this workflow does not change package visibility settings.

## First publication and adoption

After [issue #47][issue-47] published the initial multiarchitecture tooling
image, routine verification (`verify` and `release-boundary`) now runs inside
`ghcr.io/living-proof-labs/collaboration-guidelines/tooling` pinned by its
multiarchitecture index digest, with Renovate maintaining those references. The
`release-boundary` job skips cutting a new release when unreleased commits
change only those self-tooling container pins, preventing an infinite release
loop. Docker-building and Docker-host checks (`tooling-image`, `shared-host`,
and `renovate`) remain on Docker-capable hosts because they build or invoke
container images; `shared-host` runs as an optional clean-image installer test
outside the required `Repository verification gate` so upstream base pulls never
block merges or releases. Retiring the tooling and manual Dockerfiles in favor
of `browser-development` and checksummed `task` installation is tracked in
[issue #276][issue-276]. Until then, later releases still build from the
`Dockerfile`, not from the prior tooling image.

[issue-47]: https://github.com/Living-Proof-Labs/collaboration-guidelines/issues/47
[issue-276]: https://github.com/Living-Proof-Labs/collaboration-guidelines/issues/276

## Failures and recovery

An image-publication failure does not undo the already-created source release.
Never overwrite an existing image tag or release asset to hide a partial run.
Record the failed run and affected release, correct the problem, and publish a
new version. If the job fails before any image or evidence publication, an
explicitly reviewed recovery may reuse the retained tested archives, but this
workflow does not silently overwrite or resume a partial publication. A rerun
where semantic release finds no new version does not publish an image, unless
the action recovers a tag at HEAD that has no Release (see [releases](releases.md)).

Local script tests use a fake registry CLI to exercise successful publication,
existing tags, authorization errors, corrupted archives, wrong architecture or
revision, invalid tags, invalid index evidence, mismatched child digests and a registry
failure after the first architecture push. Those tests are not proof of
a successful hosted GHCR publication. The first hosted run must demonstrate both
native test jobs, the published index, and anonymous pull access before adoption.
