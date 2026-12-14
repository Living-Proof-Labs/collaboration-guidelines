<!-- SPDX-License-Identifier: Apache-2.0 -->

# Contributing and releases

## Small changes, visible decisions

Follow [Move work forward](AGENTS.md#move-work-forward). Open small PRs early;
say who or what is affected, show the relevant checks, and make the result
easy to try. For docs, check changed links and examples. For adoption, check
the released pin and the affected workflow.

Link each PR to the issue on the [Delivery board](docs/delivery-board.md).
A partial PR uses `Refs #N`, not `Closes #N`. The merge queue uses merge
commits, so a closing keyword in the description or in a commit message can
close unfinished work. If that happens, reopen the issue.

## Version the shared contract

The shared contract is the behavior and procedures that consuming repositories
adopt. Assess changes from their perspective:

- **Major:** incompatible expectations or changes that require consumers to alter
  an adopted workflow.
- **Minor:** compatible new guidance or optional procedures.
- **Patch:** compatible clarifications, corrections, documentation, or maintenance.

Explain the intended impact in the PR; do not disguise a behavioral requirement
as a wording fix. Consumers remain on their selected version tag until they
update deliberately. Publish a version before cross-repository adoption. A pin
is a released tag. See
[Integration through released tags](docs/releases.md#integration-through-released-tags).

## Release from main

Prefer semantic-release and the existing ecosystem, with generated notes
published to GitHub Releases. Release only merged, verified `main` content.
Documentation and maintenance changes must be eligible for releases, and related
upstream changes may be batched into one release.

When automation is introduced, explicitly configure and test release analysis
for documentation and maintenance changes, alongside breaking changes and
features. Do not assume default release rules publish every change type. Use
commit/PR conventions consistent with the chosen configuration and verify the
calculated version and notes before activation.

Do not commit generated changelogs or version bumps. Never delete or yank a
published tag, GitHub release, or artifact, even a broken one; fix forward with
a new release (see [AGENTS.md](AGENTS.md#release-with-consumers-in-mind)). A
deviation from semantic-release needs a concrete need and a documented tradeoff.

The [shared release implementation](docs/releases.md) implements this policy.
Release after verification on merged main; preserve existing consumer tags when
adopting it. The shared workflow/configuration is part of this repository's
versioned contract alongside the guidance.

## Keep decision history useful

Use PR discussions and GitHub Releases as the historical record. Maintain a short
rationale with source links only for constraints or tradeoffs future contributors
need to act on; update it when those facts change. A separate ADR is not required
for each change. Release notes summarize commits, so retain PR references and
necessary migration details in final merge messages.

## Existing example

The capability repository's
[v1.0.0 release implementation](https://github.com/Living-Proof-Labs/robot-capability-specs/tree/v1.0.0)
and [v1.0.0 release notes](https://github.com/Living-Proof-Labs/robot-capability-specs/releases/tag/v1.0.0)
provide an existing example: official semantic-release plugins, documentation
and maintenance patch rules, and Conventional Commit merge titles. Use this as
evidence for a later small setup change, not as a mandate to copy the whole
implementation. Upstream batching and revert filtering are acceptable.
