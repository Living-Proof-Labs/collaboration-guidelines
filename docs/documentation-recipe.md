<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- markdownlint-configure-file { "MD013": { "tables": false } } -->

# Documentation ownership and manual recipe

Readers should find the organization, choose a manual, and understand exactly
which software or contract it describes. Use this recipe with the existing
[generation and publication rules](tool-usability.md),
[developer interface](developer-interface.md), and
[independent review procedure](independent-review.md). It organizes those rules;
it does not replace their verification requirements or enable any deployment.

## One owner for each subject

| Subject | Canonical owner | Other destinations |
| --- | --- | --- |
| Organization overview, vision, architecture, and manual/project directory | Authored in `.github` (`docs/`, with the directory generated from the canonical `config/github/repositories.json` inventory) | Published by `living-proof-labs.github.io` from a pinned `.github` revision; short summaries link to the published page |
| GitHub organization welcome | `.github/profile/README.md` | Short mission, scope, and prominent root documentation link |
| Root site build, search, redirects, and deployment | Publisher: `living-proof-labs.github.io` | Contains no editable copy of organization prose or inventory |
| Docs brand for documentation sites (the landing index and each repository's docs): theme colours, fonts, `brand.css` | `living-proof-labs.github.io` [`brand/docs/`](https://github.com/Living-Proof-Labs/living-proof-labs.github.io/blob/main/brand/docs/README.md), released with that repository | New documentation sites can consume the shared theme action at a pinned release. No repository keeps its own copy or palette. The marketing website (livingprooflabs.com, `website`) and its own styles are out of scope for now |
| Shared contribution and engineering standards, including this recipe | `collaboration-guidelines` | Consumers link to their explicitly adopted release and state local additions/overrides |
| Capability requirements, conditions, acceptance criteria, and contract revisions | `robot-capability-specs` | Executors and reporters reference the contracts they actually consume |
| Product behavior, installation, public interfaces, and limitations | The owning product repository | Root offers a short description and opens its rendered manual |

`.github` is the organization root for authored content: browsing the
organization on GitHub and reading the root site show the same source. GitHub's
profile publication and organization Pages hosting remain separate mechanisms, so
the root site repository is the publisher, not a second author. See
[Organization content and its publisher](#organization-content-and-its-publisher).
Do not add remote includes, floating cross-repository builds, or copies of product
manuals; product repositories keep publishing their own manuals.

### Organization content and its publisher

Keep reusable tooling separate from authored content:

| Concern | Lives in | Never in |
| --- | --- | --- |
| Organization prose (overview, vision, architecture, contribution to that content) | `.github/docs/`, with its page list, navigation order, and redirects declared beside it | The publisher, as an editable copy |
| Repository inventory and directory descriptions | `.github/config/github/repositories.json` plus directory metadata that may name only inventoried repositories | A hand-maintained table on the site |
| Build, search, redirect pages, link/missing-page checks, deployment, and theme configuration | `living-proof-labs.github.io` (including its theme source) | `.github` (beyond running the publisher's checks on its own content) |

- The publisher consumes **one pinned `.github` commit** recorded in its repository
  (a full 40-character SHA, changed by a reviewed pull request) or, for local
  preview only, an explicitly identified working tree. It never builds from a
  moving branch.
- Each build records both identities in `build.json` and on the Version and source
  page: the content repository and commit, and the publisher commit. A reader can
  trace any published page back to its authored source.
- `.github` validates its own content in pull requests with the same publisher
  checks, run from a pinned publisher revision: missing pages, broken local links
  and fragments, unknown directory entries, and diagrams left as code fail.
- Published URLs are stable. An intentional move keeps the old URL working through
  a declared redirect that the publisher's checks verify.
- Content changes merge in `.github` first; the publisher then repins in its own
  reviewed pull request. Production deployment remains a separately authorized step.

This is the one bounded cross-repository build in the organization. It is not a
precedent for product manuals, which stay independent.

Product contracts remain with their implementer: for example, the reporter owns
its bundle schema and grading/rendering behavior, while specs owns capability
requirements. LivingProof owns its umbrella command and plugins; Common owns
its library APIs; Verifier owns fixture execution/evidence; MuJoCo owns native
engine execution. Summarize dependencies and link instead of copying their guides.
An executable MuJoCo example does not establish a capability-pipeline integration.

Keep repository Markdown canonical for authored explanations. Generate reference
and result pages from their actual sources; do not edit generated prose as a
second source. Preserve attribution and existing license scopes when moving text.
See the [ownership decision and audit](documentation-ownership.md).

## Required, conditional, and optional content

Use common offerings, not empty pages or identical menus regardless of scope.
Record an inapplicable item in the adoption review rather than inventing a feature.

| Level | Offering | Reader outcome |
| --- | --- | --- |
| Required | Start here | Understand scope, current limitations, and the first useful action or reading path |
| Required | Navigation and discovery | Reach documentation home, this manual's source, and relevant related manuals |
| Required | Version and source | Identify documentation revision, supported context, and current/historical-manual policy |
| Required | Contribute, help, and licensing | Find the real contribution path, issue/support destination, and applicable license scopes |
| Conditional: shipped software | Installation and quickstart | Choose a supported artifact/version and reproduce a useful example with expected output |
| Conditional: command interface | Command reference | Read generated actual Click, argparse, or other native help; understand exits and errors |
| Conditional: public library API | API reference | Read signatures/docstrings from the tested package, with a consumer example |
| Conditional: data or capability contract | Contract reference | Understand schemas, acceptance semantics, versions, and compatibility boundaries |
| Conditional: Task exists | Contributor tasks | Read generated Task descriptions and command summaries, with execution context |
| Conditional: executable scenarios exist | Scenarios and results | Trace named behavior to actual outcomes, source revision, run, and remaining gaps |
| Conditional: measured software coverage exists | Coverage report | Inspect measured coverage with scope, inputs, and evidence context |
| Optional | Tutorials, architecture, migration, roadmap, history | Go deeper where readers need it, without obscuring first use |

Documentation-only repositories use reading/authoring examples and applicable
document checks. They need no dummy CLI, API, runtime, or executable feature suite.
The GitHub profile retains its explicit lightweight editorial validation
exception. Organization content in `.github` uses the publisher's checks as above;
this recipe does not require releases or a search service of `.github` itself.
Other exceptions remain explicit local overrides, not implicit adoption claims.

For Task repositories, generate from the reviewed Taskfiles using native
`--list --json` and `--summary` information, as described in
[tool usability](tool-usability.md#generate-reference-pages-from-the-actual-tools).
Identify host wrappers and prepared-container commands so readers do not recurse
through Docker. Do not publish private/internal tasks indiscriminately or execute
arbitrary Taskfiles just to discover commands. Keep generation in the existing
documentation build, and check freshness alongside actual CLI/API references.

## Consistent navigation

Put **Start here: documentation** near the top of each README, linking to its
verified live manual. The root directory's primary destinations are rendered
manuals; Source and Release links are secondary. Until a manual is verified,
label the source/preview and its availability honestly rather than guessing a URL.
Excerpts and links in a README point at real files in the repository. Do not
quote a path or show a snippet for a file that is not there. Each component
repo (evaluators, reporter, verifier, Action) may publish reports from mock or
fixture runs that demonstrate its own part, clearly labelled as demo data.
Robot repos' reports remain real runs only.

Use these labels in a predictable order, omitting inapplicable offerings:

1. **Documentation home**: the organization root, available from every manual.
2. **Start here**: the current manual's landing page.
3. **Guides**: installation, quickstart, and scoped explanations.
4. **Reference**: applicable **Commands**, **API**, **Tasks**, or **Contracts**.
5. **Scenarios and results**: observable behavior and recorded outcomes.
6. **Verification**: reproduction, measured coverage, and limitations.
7. **Contribute**: adopted shared standards and local instructions.
8. **Version and source**: documentation identity, evidence, and historical policy.

Keep **Source**, **Help / report an issue**, and **License** easy to find in the
header or footer. Link **Security** only to an established reporting destination;
do not invent an address, imply private reporting is enabled, or send sensitive
reports to public issues by default. Record a missing security route as a gap.
Put publication operations and historical investigations below normal reader tasks.

Use the canonical `https://docs.livingprooflabs.com/` for Documentation home;
resolve it from nested pages rather than using a fragile `../` chain. The local
Home/logo link may still open the product landing. Related-manual links should
open the relevant rendered explanation; the root provides the complete directory.
Keep navigation usable on mobile and by keyboard, including without badge scripts.

Current manual/root/source-directory links are intentional navigation exceptions
to cross-repository version pinning. Record this bounded exception in the adopting
repository; it does not permit floating guidance, dependencies, templates,
downloads, or executable examples. A current rendered guide is a reading aid,
not a replacement for fetching the explicitly adopted version of shared rules.

## Version links and truthful badges

Reuse a visible GitHub/source header affordance, with a separate documentation
identity link. Prefer plain accessible text when a badge adds no information.
Do not rely on a third-party badge or a client-side release lookup for identity.

| Label | Meaning and destination |
| --- | --- |
| Docs: development | Exact immutable source tree/commit used to build this manual (commit SHA in link href/title); full hash in Version and source |
| Docs: released version | Only when the manual actually describes that released revision; link its tag and record the resolved commit |
| Package release: version | Actual published package release; separate from documentation or test-candidate identity |
| Catalog/guidelines release: version | Actual published source release where no application package exists |
| Verification: workflow/branch | Real workflow and its results; scope named, not a universal product-quality claim |
| Documentation | Verified rendered reading destination, not evidence that a particular deployment passed |
| License | Accurate license index or scoped terms; mixed prose/code/spec licenses stay explicit |
| Software coverage: measured value | Optional measured report for identified inputs, never an invented or static percentage |

A moving development manual can describe a candidate built with `0.0.0` or a
development package version. Do not label that candidate a stable release, even
if a newer release appears in the repository header. Keep source commit, package
metadata, tested dependency versions, and verification run distinguishable.
Only advertise maintained historical manuals; otherwise link source release tags
and state the limit. Exact source SHA links identify evidence, not a substitute
for published version-tag dependencies.

Reuse existing scenario/result generation rather than a parallel inventory.
Show passed, failed, skipped, and untested outcomes at the tested revision, with
stable scenario identities and missing/unspecified behavior visible. If reporting
a percentage, name the denominator. A test that correctly detects a capability
failure can pass: test outcome and capability grade are different fields.
Line coverage is separate from scenario completeness, capability, quality, safety,
and sufficiency of evidence. If no coverage was measured, say so.

## Adoption checklist

Use a focused repository PR after the recipe is reviewed and published. Until
then, this change is review material; do not claim the recipe is in v5.0.0 or
invent the next version tag. New required navigation/ownership expectations alter
the adopted contract and must be assessed under the
[release compatibility policy](../CONTRIBUTING.md#version-the-shared-contract).

- [ ] Inventory existing authored/generated pages, URLs/fragments, Taskfiles,
  public interfaces, tests/results, licenses, and existing adoption work.
- [ ] Select the published guidelines tag containing this recipe, resolve its
  commit, read it, and record local additions and justified exceptions.
- [ ] Assign each subject to its canonical owner; create target content before
  replacing duplicates with short links. Preserve licensing and attribution.
- [ ] Apply required and applicable offerings, common navigation, accurate
  badges, and separate documentation/source/package identities.
- [ ] Preserve published deep links and fragment bookmarks with retained anchors,
  forwarding pages, or tested redirects; update internal links to final targets.
- [ ] Keep exact dependency/template/workflow pins. An AGENTS update does not
  silently upgrade release workflows or known-good demonstration dependencies.
- [ ] Run existing documentation checks and applicable generation/result checks;
  verify local paths/fragments and separately check remote destinations.
- [ ] Link a preview of the changed deliverable when useful. Request independent
  review when it adds value; keep checks scoped to the change. No new settings
  are implied.
- [ ] After authorized deployment, verify the README-to-manual journey, root and
  sibling discovery, desktop/mobile/keyboard navigation, deep-link reload, and
  applicable search with a known term and opening its result.
- [ ] Match live source identity to the deployment and result inputs. Exercise
  badge destinations and check usable navigation if badge scripts are unavailable.
- [ ] Record URL, source, run, outcomes, and remaining limits. Follow the existing
  14-day review-artifact default and documented exceptions; the live manual is
  separate from expiring downloads. Add its root-directory entry after acceptance.
- [ ] Add the pull request manual preview workflow (see
  [Pull request manual preview](#pull-request-manual-preview)).

Reuse prepared publication cleanup and existing issues rather than creating
duplicate work. Apply this recipe through deliberate per-repository adoption;
publishing these guidelines does not itself migrate content or enable Pages.

### Pull request manual preview

Use the preview to make a PR easy to try. Link the exact page, report, or
example in the PR and tell readers what to look for. A preview is a delivery
aid, not an extra approval step for unrelated changes.

Every repository with a manual runs a read-only preview workflow on pull
requests, following the reference
[`livingproof-sim` `Repository manual` workflow](https://github.com/Living-Proof-Labs/livingproof-sim/blob/bc3f5567ec7310b1f86812e1ee6aaac3bb406b0d/.github/workflows/manual.yml):

1. Runs on `pull_request` (`opened`, `synchronize`, `reopened`, `edited`, plus
   `closed` where previews are published; the job skips on `closed`, which only
   wakes the publisher) with read-only permissions: `contents: read`, plus
   `actions: read` only when it downloads another run's artifact (evaluator-mcp
   reads its installed system-test report). It has no Pages or `id-token`
   permission and never deploys itself.
2. Checks out with `persist-credentials: false` and sets up the pinned
   toolchain with SHA-pinned actions (`setup-uv` with Python 3.12 and
   `go-task/setup-task` with Task `3.54.0`).
3. Runs `task manual:setup`, `task manual:build`, and `task manual:verify` — the
   same Task entry points a contributor runs locally
   ([Preview and validation](manual.md#preview-and-validation)).
4. Uploads `artifacts/manual/` as
   `repository-manual-preview-${{ github.run_attempt }}` under
   `if: ${{ !cancelled() }}`, with `retention-days: 14` and
   `if-no-files-found: error`, so reviewers can download the preview even when
   verification fails and a missing build fails loudly. In preview mode the
   shared `build-manual` action also uploads the built HTML as
   `pr-preview.tar` in a `pr-preview-site` artifact (also `retention-days: 14`).
5. Stays separate from publication: it never deploys. No branch or pull
   request can change the main manual's content; main is always the latest
   release's manual, and no repository has an exception.

The shared `publish-pr-previews` reusable workflow (Aaron's 14 Dec 2026 decision;
[living-proof-labs.github.io#174](https://github.com/Living-Proof-Labs/living-proof-labs.github.io/pull/174),
corrected by
[#180](https://github.com/Living-Proof-Labs/living-proof-labs.github.io/pull/180))
publishes the latest release's manual as main plus the open pull requests'
previews, so reviewers can open a pull request's manual without disturbing
main. It runs after each completed same-repository pull request manual run,
including the run a close triggers, and the release workflow's `deploy-docs`
job assembles the site the same way:

- Main is always the latest published release's manual, built at the release
  tag's exact commit with the release version as its identity. A pull request
  run redeploys main with that unchanged release content; it never builds main
  from a branch. With no published release nothing is deployed.
- It publishes only open same-repository pull requests. Fork pull requests
  are rejected, and a fork's run does not trigger a deploy.
- The reusable workflow does not filter its trigger, so every adopting
  repository's caller must carry the same job guard as
  [evaluator-mcp#51](https://github.com/Living-Proof-Labs/livingproof-evaluator-mcp/pull/51).
  Without it, fork pull request runs and merge-queue runs wake a deploy:

  ```yaml
  if: >-
    github.event.workflow_run.event == 'pull_request' &&
    github.event.workflow_run.head_repository.full_name == github.repository
  ```

- Each preview is the `pr-preview-site` artifact from the latest successful
  same-repository `pull_request` preview run for the pull request's exact head
  SHA, placed under `pr/<number>/`. `pr/index.html` lists the active previews
  with title, number and short SHA.
- Archives with unsafe paths, symlinks or hard links are rejected. A missing,
  expired or invalid preview is skipped without failing the deploy.
- The site is rebuilt from scratch on each deploy, so a closed or merged pull
  request's preview is removed at the next deploy, normally the one its close
  triggers. Previews refresh after each pull request manual run and on close,
  as well as at a release deploy.
- Every deploy, the release deploy included, runs in the one
  `repository-manual-pages` concurrency group, so deploys never race and a
  release keeps the open previews.
- The publishing job has `contents: read`, `actions: read`, `pages: write` and
  `id-token: write`. It never writes pull requests or comments.
- Repositories whose workflow guard tests (`tests/test_action_guards.py`)
  previously hardcoded `release.yml`'s `deploy-docs` job as the sole holder of
  `pages: write`, `id-token: write`, and `actions/upload-pages-artifact` must
  update those guards when adding `manual-previews.yml` so only `release.yml`
  and `manual-previews.yml` `deploy-docs` jobs hold that exact mapping (see
  [report-action#33][report-action-preview-guards]).

A repository may instead call `manual.yml` as a reusable workflow from its
`verify.yml` (add `workflow_call`), so the preview also runs in the merge queue
and the verification gate can require it. `livingproof-verifier` and
`verify-action` do this; the requirements above still apply to the called
workflow.

### Static asset passthrough

Repositories with pre-built or generated static files (such as assembled
fixture reports, HTML viewers, or images) should pass them through using the
shared [`build-manual` action (`v2.4.0`)][build-manual-v2-4-0] and
[shared repository-manual builder template][manual-template-v2-4-0] instead of
custom `cp` steps in `Taskfile.yml` or raw `<a href>` HTML links:

- Default `static-dirs: 'docs/reports docs/static'` passes through existing
  `docs/reports/` and `docs/static/` trees safely after `task manual:build`, and
  `static-dir` / `static-destination` supports external build directories such
  as `${{ runner.temp }}/reports`. Symlinks, hard links, special files, path
  traversal, collisions, and reserved paths are rejected.
- Listing relative directories under `"static_dirs"` in
  `tools/manual/manual.json` keeps relative Markdown links targeting static
  assets such as `reports/index.html` local during both CI and local
  `task manual:build` runs. Put Markdown-embedded images under a
  repository-local static directory such as `docs/static/` so they exist in
  Zensical's build source before strict validation.

[report-action-preview-guards]: https://github.com/Living-Proof-Labs/report-action/pull/33
[build-manual-v2-4-0]: https://github.com/Living-Proof-Labs/living-proof-labs.github.io/tree/v2.4.0/.github/actions/build-manual
[manual-template-v2-4-0]: https://github.com/Living-Proof-Labs/living-proof-labs.github.io/blob/v2.4.0/templates/repository-manual/build.py
