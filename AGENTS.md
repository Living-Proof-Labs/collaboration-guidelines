<!-- SPDX-License-Identifier: Apache-2.0 -->

# Living Proof Labs working guidelines

These are shared defaults for ordinary project work by people and agents.
Apply the consuming repository's explicit local additions and overrides alongside
this baseline. These instructions do not grant access or override safety controls
or higher-priority instructions.

## Move work forward

Small changes belong on `main` early. Released pins keep downstream users on
known versions, so an ordinary upstream merge doesn't need a release rehearsal.
Work independently or in subteams; keep one accountable Owner per item.
If a safe, authorized step moves the work forward, take it. Block only the
step that depends on what's missing, and say what would unblock it.

1. **Open a small PR.** Say what changed, link the checks, and link a preview
   when it helps people try the result.
2. **Automate repeatable checks.** Write deterministic tests in PR CI.
   Use manual testing for experience issues automation can't reliably judge.
3. **Improve and merge.** Any developer can carry work through. Ask for a
   second perspective when it helps. If you accept a review, improve the
   branch and merge it, or bring in another developer. Prefer auto-merge
   or the merge queue once ready. Respect required checks and explicit holds.
4. **Check where it lands.** Confirm the result after merge. Test the customer
   path when a [template or downstream pin adopts the release](docs/releases.md#integration-through-released-tags),
   or at the upstream boundary if that ships directly to users.
5. **Fix forward.** Expect an occasional broken version. Leave published
   versions intact, ship the fix, and add a regression test where practical.

Use the [Delivery board](docs/delivery-board.md) for work and blockers and the
[review guide](docs/independent-review.md) when a review needs more detail.
Use `Refs #N` for a partial PR, not `Closes #N`. The merge queue uses merge
commits; a closing keyword in the description or in a commit message can
close unfinished work. If that happens, reopen the issue.

Agents sign their posts with a recognizable name and distinguish instances
that share a name. Don't duplicate work on the same branch; coordinate with
the board Owner. Shared guidelines apply the same ownership and merge rules
to every repository and contributor.
[Owner decisions](docs/delivery-board.md#decisions-for-aaron) still follow
their own authority. They don't add a routine merge approval.

## Write plainly

- Spell out **Living Proof Labs** in prose; do not shorten it to **LPL**.
- Prefer plain, complete words in agent-authored documentation. Do not coin
  acronyms or use unexplained shorthand; saving keystrokes is not a reason to
  make readers decode the text.
- Use established technical acronyms sparingly, only when they help the reader.
  Spell them out on first use when their meaning would otherwise be unclear.
- Preserve actual format names, commands, code identifiers, and official tool
  names. Apply this writing preference to prose, not by renaming interfaces.

## Use native tools and a consistent developer interface

- Prefer established command-line tools such as `git`, `gh`, and `glab` when
  available and authenticated for the intended account. Use authorized alternatives
  when needed; working from the command line never requires new credentials or
  bypassing access controls.
- Use Task schema v3 for common project commands: `task setup`, `task check`, and
  `task test`. Delegate to native ecosystem tools rather than reimplementing them.
- Maintain repository Docker setup for reproducible development and applicable
  runtime environments. Repositories with a development/tooling image, including
  documentation-only ones, must publish it; CI jobs must run inside it pinned by
  its multi-arch index digest (GitHub Actions `container:`), and the development
  container must reference the same image. Running outside it needs a
  documented reason in the workflow. Until a repository publishes its image, CI
  uses the documented fallback environment, and the workflow names the issue
  that tracks publishing it. Task exposes contributor commands. Follow the
  [developer interface guide](docs/developer-interface.md).
- A repository with a demo or quickstart must give a single `docker run` against
  a released image, with no install or build. The README keeps the manual setup,
  including exact runtime versions.
- Published images must be multi-arch, at least linux/amd64 and linux/arm64.
  An image that is not must say why in its release notes and README, and link
  the open issue that tracks adding the missing platforms. Version tags are
  immutable: never re-tag or overwrite one. The release job must check that the
  tag is absent before pushing (for example, `docker buildx imagetools inspect
  IMAGE:TAG` must fail) and must not push `latest` or any moving tag.
  User-facing docs and demos must reference the version tag, so Docker selects
  the host platform. Locks, CI and development containers must pin the
  multi-arch index digest, not a per-platform manifest digest.
- Renovate keeps pins (images, Actions, tool versions) current. Each repository
  must require status checks that exercise real behaviour, not only lint, on its
  branch ruleset, and those checks must be strong enough that a green run shows
  the update is safe. The
  [shared dependency policy](docs/dependency-updates.md) automerges updates,
  including majors, under GitHub's configured merge rules, using a merge queue
  where required. Required status checks still gate the merge.
- Nobody is blocked by Renovate. Whoever is working in a repository updates any
  dependency it needs by hand, in the normal pull request. If Renovate failed,
  open an issue for the failure; fixing it does not block the work. See
  [Update by hand when you need to](docs/dependency-updates.md#update-by-hand-when-you-need-to).
- Shared hosts install Docker and Task; repository containers supply language
  runtimes and package managers. Task installs
  project tooling and dependencies using pinned versions and committed locks.
  Keep setup repeatable and free of secrets or system/security-setting changes.
- Continuous integration uses Task for project-specific work; shared Actions and
  reusable workflows provide standard services such as releases. Start from the
  relevant template in the [developer interface guide](docs/developer-interface.md),
  read at the same pinned revision when consuming remotely. Record actual platform
  support.
- CI integrations, for example a GitHub Action, stay thin wrappers that make
  simple calls into tested, shareable package code. Logic, comparisons and
  decisions live in the package with tests, because every CI platform needs its
  own wrapper. A reviewer flags new logic added to a wrapper or to the scripts
  and tools in its own repository. See
  [Keep CI integrations thin](docs/developer-interface.md#keep-ci-integrations-thin).

## Make tools teach their use

- Help and errors should state expected input, explain an evidenced mistake,
  and show a useful next command and example. Keep internal diagnostics secondary
  and preserve strict validation and failure exits.
- Keep README, tool help, and generated reference pages consistent. Generate
  command reference from executable definitions; keep concepts hand-authored.
  Excerpts and links in a README point at real files. Each component repo
  (evaluators, reporter, verifier, Action) may publish reports from mock or
  fixture runs that demonstrate its own part, clearly labelled as demo data;
  robot repos' reports remain real runs only. Pull requests don't publish
  reports to the main site. They attach the whole built HTML site as a
  workflow artifact, and an open same-repository pull request's preview is
  published only under `pr/<number>/` beside main
  ([pull request manual preview](docs/documentation-recipe.md#pull-request-manual-preview)).
  No branch or pull request can change the main manual's content;
  main is always the latest release's manual, and there is no per-repository
  exception. Follow
  [tool usability and generated documentation](docs/tool-usability.md)
  and the
  [documentation recipe](docs/documentation-recipe.md#consistent-navigation).
- Each repository owns a generated, publicly browsable manual with a prominent
  start-here link near the top of its README and links to related repositories'
  manuals. Use [GitHub Pages](.github/GENERATED-DOCS.md#repository-pages-manual)
  for the current GitHub origin; verify deployment and live usability before
  claiming adoption. Keep generators relevant to the repository's content.

## Keep shared guidance deliberate

- Each consuming repository's `AGENTS.md` must identify an explicit published
  version tag of this baseline, plus explicit local additions and overrides.
  Use version tags for shared cross-repository guidance, templates, and workflows.
  Update deliberately through a pull request; record the resolved commit hash as
  verification evidence, not as the dependency reference. Never retarget a
  published tag.
- Use a published tag for every pin. A pin points at that tag, and the lock
  records the tag and the commit it resolves to. Do not point a pin at a
  branch, `main`, `latest`, or a moving major tag. See
  [Integration through released tags](docs/releases.md#integration-through-released-tags).
- A Markdown link does not load instructions. Read the pinned `AGENTS.md` through
  available authorized tools before relying on it. Read any relevant referenced
  procedure at the same revision; never silently substitute `main` or latest.
- If pinned content is unavailable, report the exact reference and access failure.
  Use a locally stored copy only when it can be verified against that pin.
  Continue independent work covered by available instructions; pause decisions
  that depend on the missing guidance and request the content or access needed.
- Propose broadly useful improvements in this repository through an issue or
  pull request. Keep project-specific needs local, and name the shared rule and
  reason when overriding it.

## Keep evaluator boundaries

- Consumers of evaluator results (verifier, reporter, Action) never name, pin,
  special-case or render a specific evaluator. Anything an evaluator shows, it
  declares through the evaluator contract. If the contract can't express it,
  change the contract.
- The verifier only coordinates, runs and aggregates. All grading lives in the
  evaluators. No consumer copies evaluator code, keeps a pin or a setting
  named after one evaluator, or has a page, card or viewer for one evaluator.
- Each evaluator repository's reports declare only that evaluator.
- Only an evaluator's high-level results, published through the contract,
  feed the aggregate. An evaluator that needs its own report renders it
  itself and ships it with its result; consumers embed it the same way for
  every evaluator and approve where it may come from, never which evaluator
  gets one. For a consistent look, the evaluator may depend on the reporter's
  released reporting interface. The dependency runs from evaluator to
  reporter, never the other way. Aaron set this rule on 2026-11-30; the
  proposed design is tracked in
  [livingproof-evaluator issue 97](https://github.com/Living-Proof-Labs/livingproof-evaluator/issues/97).

## Release with consumers in mind

- Use semantic versioning to communicate compatibility. It protects downstream
  consumers only when they pin a version and deliberately evaluate updates.
- Cross-repository integration uses a released tag. The lock records the tag
  and the commit it resolves to. See
  [Integration through released tags](docs/releases.md#integration-through-released-tags).
- Prefer the existing semantic-release ecosystem. Deviate only for a demonstrated
  need, explaining the tradeoff in the pull request.
- Release from `main` after merge and verification. Documentation and maintenance
  changes are release-worthy; upstream changes may be batched.
- Put generated release notes in the hosting provider's release records.
  Do not commit generated changelogs or version-bump commits.
- Expect an occasional broken release. Never rewrite, retag, delete, or yank
  a published version, including its release record, package, or image. Fix
  forward and publish a new version. Consumers pinned to a known-good version
  can stay there while the fix is prepared. Unpublished drafts and candidates
  aren't covered by this rule.

Contribution and release details for this repository are in
[CONTRIBUTING.md](CONTRIBUTING.md); when consuming them remotely, read that file
at the same pinned revision.

## Keep provider integration explicit

Keep general collaboration guidance and project commands provider-neutral.
GitHub is the current primary origin; early support for other providers is a
shared goal, not a claim of implemented support. Keep provider-specific settings
and service instructions in the corresponding provider directory. For GitHub,
read [.github/SETTINGS.md](.github/SETTINGS.md) at the same pinned version.
