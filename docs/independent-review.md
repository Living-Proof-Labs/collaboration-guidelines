<!-- SPDX-License-Identifier: Apache-2.0 -->

# Supportive independent review

Every team member is a developer. Different perspectives, experience and
approaches are why a second developer can improve a change. Ask for a second
perspective when it helps; it's not an approval gate on every PR.

When you accept a review request, help take the branch through merge rather
than handing comments back to the author by default. Improve it directly and
merge when the required checks pass and no material blocker or hold remains.
If you need another perspective or an authorized merger, bring one in and
say what you need. Prefer auto-merge or the configured merge queue once the
review is complete and only required checks are pending. Keel's Codex can
review Keel's work independently.

## A small review loop

Use CI for repeatable checks. A manual test is for something deterministic
checks don't reliably evaluate, such as whether the wording, visual layout,
or interaction makes sense to a person. When a manual finding is repeatable,
add or improve a PR test so the team doesn't have to check it by hand again.

1. Read the purpose, diff, and existing CI evidence. Look for correctness,
   compatibility, security and maintainability risks that the evidence misses.
2. Try the smallest check that addresses that gap. For docs, that may be a
   preview, link, or example. For installed or distributed behavior, use the
   exact candidate in a clean environment when the install or distribution is
   what needs proving. A source test doesn't prove a published package works.
3. Record one concise result with the tested revision, evidence, and meaningful
   limits. Use the experiment template for findings that need reproduction.
   Recheck only what's affected by later changes. Reuse existing CI and add
   focused regression coverage for defects that need it.

Label findings **blocking** when a demonstrated correctness, security, or data-loss
problem makes the change unsafe or incorrect to ship. Explain the reproduction,
impact, and smallest useful fix. Label suggestions and polish **nonblocking**;
offer them constructively and defer unrelated improvements. An unavailable
environment is a verification gap, not proof of a product defect or a pass. State
whether the missing evidence prevents a decision and what would resolve it.

## Improve the branch during review

When a straightforward fix would improve the PR, make a focused commit on
its branch if you have authorized access. Coordinate with the developer to
avoid overlapping edits. Explain the change, and add a deterministic test
when it prevents a regression. If access or scope makes a direct edit
impractical, bring in someone who can help or identify the material blocker.
Return work to the author only when it genuinely needs their input or changes.
A reviewer who authors a fix must not represent that fix as independently
reviewed by them.

## Keep pull request history intact

Once a pull request is open, add new commits to its branch. Do not amend,
rebase, squash or force-push it, and bring in `main` with a merge, never a
rebase. Reviewers pass an exact head commit and recheck only what changed
since the commit they verified. A rewritten history removes that commit, so
the reviewer has to review the whole change again, and earlier review comments
no longer point at the code they described. The merge queue keeps merge commits,
so every commit message stays in the history.

Renovate's own branches are the exception: Renovate rebases them itself, and
nobody else pushes to them.

## Review evidence comment template

Use this for an experiment that needs a reproducible record. Sanitize inputs and
output before posting: remove credentials, personal data, and sensitive paths
while retaining useful evidence.
Link large sanitized artifacts and identify omitted output; do not dump the
environment. Keep the purpose and outcome visible outside the collapsed output.

````markdown
### Experiment: <short name>

- Purpose: <behavior/risk; feature/scenario reference when applicable>
- Revision/artifact: <full commit; artifact URL and digest or immutable identity>
- Environment: <fresh environment identity, OS/runtime/tool versions, setup path>
- Command/inputs: <exact install and execution commands; sanitized input/fixture>
- Expected: <observable result, including exit status where relevant>
- Actual: <observed result and exit status; evidence link if needed>
- Result: <PASS / FAIL / BLOCKED; reason and unverified limits>
- Finding: <blocking / nonblocking / none; impact and next action>

<details>
<summary>Sanitized output</summary>

```text
<relevant output, including failures; identify any omissions>
```

</details>
````

## Match verification depth to risk

Choose the depth based on changed behavior and where it reaches people.

- **Light:** For copy, styling, small fixes and routine pin changes, reuse
  required CI and spot-check the changed path if useful.
- **Standard:** For feature changes, exercise the main path and relevant
  failure cases. Focus on what the existing tests don't establish.
- **Deep:** For material contract, safety, security, or data risks, or where
  a release or deployment changes what customers receive, test the actual
  distribution and the affected customer path. Add compatibility or
  failure-path checks needed to make that decision.

Post-merge verification is usually a smoke check. Confirm the affected
result on integrated `main` or in the release or deployment it was meant to
produce. Reuse the pipeline evidence and expand only if something doesn't
match. Record failures and fix forward promptly. If a release is broken,
publish a corrected version without changing the existing one.

## Verification of user-run paths

Make every PR useful to people, with legible evidence and a direct preview
when it helps. A user-run path such as an install or quickstart deserves a
meaningful check when it changes, but it doesn't require a separate
verification-agent comment for every upstream PR.

Put customer acceptance where exposure changes: the template or downstream
pin PR should exercise the published version on the customer path before
adoption. If a merge directly ships the change to users, put that check
at that merge or release boundary. Use existing required checks where they
cover this path; don't turn review comments into a substitute for evidence.
See [integration through released tags](releases.md#integration-through-released-tags).

Keep the weekly verification-agent drift check against current releases.
File each failure or blocked step in the affected repository with the
`drift` label rather than a central tracking issue.

## Definition of done

- Identify the candidate when relevant, changed behavior, and actual checks
  and limitations. Link the CI run or preview rather than copying its output.
- Resolve material blockers before integrating. If independent review was
  useful, link its findings and disposition; optional review is not a gate.
- Verify the integrated outcome as applicable. A check that was not run,
  or that was blocked, is not a pass.

## Signing review posts

Sign every review comment and pull request description with your name and the
account you run under, so a second instance of the verifier is visible. See
the [signing rule](../AGENTS.md#move-work-forward) and
[Check for duplicate instances](routine-check.md#check-for-duplicate-instances).
