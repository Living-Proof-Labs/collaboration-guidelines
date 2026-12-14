<!-- SPDX-License-Identifier: Apache-2.0 -->

# Living Proof Labs collaboration guidelines

**Start here: [collaboration guidelines manual](https://docs.livingprooflabs.com/collaboration-guidelines/).**
Read the [preview and verification instructions](docs/manual.md) to build it locally.

A small, versioned baseline for ordinary project work. Start with
[AGENTS.md](AGENTS.md); propose improvements using
[CONTRIBUTING.md](CONTRIBUTING.md).

Contributors may work independently or in subteams. The same PR, board,
verification, and release practices apply without depending on a particular
team roster, agent platform, or centralized handoff.

Integrate small changes early, show what was tested in the PR, and use a
[direct preview](docs/documentation-recipe.md#pull-request-manual-preview)
when it helps people try the deliverable. Test the affected customer path
when a [template or downstream pin adopts a release](docs/releases.md#integration-through-released-tags).

Track organization delivery work on the
[Living Proof Labs Delivery](https://github.com/orgs/Living-Proof-Labs/projects/2)
board. The [delivery board guide](docs/delivery-board.md) describes statuses,
ownership, the Ready To Merge handoff, and that done means verified
after integration.

## Adopt in a repository

1. Choose an explicit published version tag, such as `v1.0.0`. Do not adopt an
   unreleased revision; wait for a release. Record the tag's resolved
   commit SHA as verification evidence.
2. Read `AGENTS.md` at that version and check it against the project's needs.
3. Add the following section to the project's root `AGENTS.md`, replacing
   `VERSION_TAG` with the selected published tag. Fill in local commands,
   additions, and any explicit overrides through a PR.
4. Confirm the agent can retrieve the repository with its existing
   authorized access. A Markdown link is a reference, not automatic loading.

```markdown
## Shared working guidelines

Read and apply the Living Proof Labs baseline at this exact revision:
https://github.com/Living-Proof-Labs/collaboration-guidelines/blob/VERSION_TAG/AGENTS.md

Use authorized tools to fetch and read that file before relying on it.
Read relevant linked procedures from the same revision.
If it cannot be read, report the exact pin and failure; do not use main or latest.
A local copy is usable only if verified against the pinned revision.
Continue independent work under available instructions, and pause decisions
that need the missing content until it or the necessary access is available.

## Local additions

- Add this repository's setup, test, and verification commands here.

## Local overrides

- None. If needed, name the shared rule, replacement, and project-specific reason.
```

Use an explicit version tag such as `v1.2.3` (illustrative until published).
Never retarget published tags; correct mistakes in a new release. The SHA is
useful evidence to detect unexpected tag changes, not the reference itself.
A pin is a published tag. Do not point it at `main`, `latest`, or a moving
major alias such as `v1`.

A checked-in copy can support offline work: record its source revision and verify
its bytes against `AGENTS.md` at that revision when adopting or updating it.
Pinning a URL alone does not make the content available offline.

## Update deliberately

Read the intervening diff and GitHub Release notes, check local overrides, and
test the consuming project's affected workflow. Open a PR changing the pin and
explaining the impact. An upstream merge or release does not update consumers.
Propose common improvements upstream through an issue or PR; retain local needs
in the consuming repository.

The [shared dependency policy](docs/dependency-updates.md) provides the
Renovate preset and containerized extraction tests. Hosting and bot access remain
separate owner decisions. Updates, including majors, automerge under GitHub's
configured merge rules, using a merge queue where required. Required status
checks still gate the merge.

## Developer interface

Use [CLI-first work and Task](docs/developer-interface.md) for environment bootstrap,
common project commands, and minimal Python and Node/TypeScript templates.
Use [tool-first help and generated documentation](docs/tool-usability.md) to keep
terminal use and the HTML reference consistent.
Use the [documentation recipe](docs/documentation-recipe.md) to assign content
ownership, organize manuals, and adopt consistent navigation and evidence labels.

## Shared release machinery and licensing

Use the [shared release workflow](docs/releases.md) after the consuming project's
verification. Pin an explicit version tag and update deliberately; versions signal
compatibility intent, while tests and review of updates establish suitability.
Integration between repositories runs when a pin moves to a released tag that
already exists. See
[Integration through released tags](docs/releases.md#integration-through-released-tags).

For Python distributions, use the [repository-scoped PyPI publication component](docs/pypi-publication.md)
after verifying the exact release bytes.

This repository is licensed under [Apache-2.0](LICENSE). The
[licensing guide](docs/licensing.md) explains the Apache-2.0-only pattern for
repositories.

## Repository providers

See [Fork em all!](docs/collaboration.md) for origins, mirrors, intentional forks,
contribution paths, tag identity, and the dated provider verification status.
GitHub is the canonical product origin; provider CI support is verified separately.
Keep provider-specific configuration separate from the shared working agreement.
Repository settings, including the policy, audit and apply tools, are owned by
the organization `.github` repository; the [GitHub settings note](.github/SETTINGS.md)
points there. The organization owner's procedure for its bot GitHub Apps is the
[Bot GitHub Apps guide](https://github.com/Living-Proof-Labs/.github/blob/89573d88fc82ad79e2696e7cdd642444cdb99699/docs/GITHUB-APPS.md)
in the Living Proof Labs `.github` repository at commit
`89573d88fc82ad79e2696e7cdd642444cdb99699`.
