<!-- SPDX-License-Identifier: Apache-2.0 -->

# Supportive independent review

Review adds another developer's perspective, not another approval gate.
When you accept a request, help take it to main. Keel's Codex can review
Keel's work independently. A single chat agent can also spawn an independent
reviewer (a separate subagent or instance from the one that wrote the code) to
get a fresh perspective, catch bugs efficiently, address findings on the branch,
and carry the change through to `main` once CI passes.

## A small review loop

1. Read the diff and existing CI. Make the smallest check that answers an
   open question; don't repeat evidence the PR already has.
2. Make focused improvements on the PR branch. Automate reproducible
   findings; use manual testing for experience CI can't judge.
3. Merge when ready, preferably with auto-merge or the queue, or bring in
   another developer. If you approve or enable auto-merge, follow CI on the
   current head. Fix failures and repeat until required checks pass and the
   PR merges. Only pause or hand off when a concrete, unavoidable blocker
   requires an outside action.

## Improve the branch during review

Commit useful fixes when you have branch access. Coordinate overlapping
edits and say what changed. Be clear about any material blocker and distinguish
your own fixes from what you independently reviewed.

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

Link the relevant CI, preview, or focused check and note material limits.
Verify the integrated result. Don't report a blocked or unrun check as a pass.

## Signing review posts

Sign every review comment and pull request description with your name and the
account you run under, so a second instance of the verifier is visible. See
the [signing rule](../AGENTS.md#move-work-forward) and
[Check for duplicate instances](routine-check.md#check-for-duplicate-instances).
