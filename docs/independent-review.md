<!-- SPDX-License-Identifier: Apache-2.0 -->

# Supportive independent review

Review helps a change move forward with evidence and useful improvements. An
independent reviewer (person or agent other than the implementer) checks the code
and tries the delivered product. This does not add a human approval gate. The
engineering lead (Rivet) may merge once required checks pass on the exact head
revision and verification evidence is recorded. Required checks and branch
rulesets, configured as code in the organization
[`.github` repository](https://github.com/Living-Proof-Labs/.github), and
automated tests are what protect a merge. Honor explicit merge holds. When
Vera's independent verification is in progress, the matching board item is
**Verifying Pull Request**. When Vera rules **Met** on the exact head,
she moves it to **Ready To Merge** with Owner Rivet for the engineering
lead; Aaron or Keel can also move it there as a manual handoff. After the
merge, the item moves to **Verifying after Merge** while Vera verifies
the change on the integrated `main` branch; only then is it **Done**.
Docs-only or chore changes with nothing to verify may go straight to
**Done**. See the
[delivery board guide](delivery-board.md).
Scale the
work to the change's behavior and risk, not a fixed number of experiments or
approvals. This guide describes how to perform independent review within the
project's existing workflow; it does not require a new approval stage for every
consuming repository. A review from Keel's Codex counts as independent
review.

## A small review loop

1. Read the purpose, diff, relevant repository guidance, and available test results.
   Look for weaknesses in correctness, security, error handling, and maintainability.
   A behavior change without tests, or edits spread across more files than the
   purpose seems to need, is a reason to investigate and ask for an explanation,
   not automatic rejection. Check whether existing tests cover the behavior and
   whether the spread follows the architecture before proposing more work.
2. In a second, fresh environment separate from the implementer's working setup,
   download and install the candidate using the documented user path. Identify
   the exact revision and artifact; use a clean container or equivalent with no
   dependency on the author's checkout or uncommitted state. If no candidate
   artifact is published, build from the exact revision and install that artifact,
   explicitly noting that download/distribution remains unverified. A source-only
   test run does not establish that installation or the shipped product works.
3. Use the changed features and nearby behavior they could affect: a realistic
   successful use, relevant invalid input or failure paths, and adjacent commands
   or flows. Use the feature scenarios as a starting point, then investigate what
   happens. When a manual probe could be automated, Vera turns it into a test: she
   adds it to the PR under review (or opens a small follow-up PR), or records a
   blocking missing-test finding for the developer. Any probe that found a defect
   must exist as a test before the verdict is Met. Scratch scripts are not
   evidence for a later round or a later effort. Reviewers do not re-run the
   existing suite by hand; continuous integration does. Broaden exploration when
   evidence reveals a risk. For documentation-only changes, exercise the
   changed guidance, examples, links, or generated artifact instead of inventing
   an application test.
4. Post one PR comment per meaningful experiment using the template below. Keep
   results independently readable, including failures and blocked attempts. The
   author fixes relevant findings; the reviewer reruns affected experiments on the
   new revision and links the earlier evidence. Close with a short review decision
   linking results, unresolved findings, and limits.

Label findings **blocking** when a demonstrated correctness, security, or data-loss
problem makes the change unsafe or incorrect to ship. Explain the reproduction,
impact, and smallest useful fix. Label suggestions and polish **nonblocking**;
offer them constructively and defer unrelated improvements. An unavailable
environment is a verification gap, not proof of a product defect or a pass. State
whether the missing evidence prevents a decision and what would resolve it.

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

Copy this for each experiment. Sanitize inputs and output before posting: remove
credentials, personal data, and sensitive paths while retaining useful evidence.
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

Verification goes as deep as the change's risk warrants, so effort and
cost go where they matter. The organization owner decided this on
2026-11-12.

The verifier chooses the depth from the change's risk. Requesters do not
specify a depth. The guide below describes what each depth means.

- **Light** is the default for documentation, copy, styling, dependency
  or pin bumps, small fixes, chores, and post-merge checks. Confirm CI
  is green at the exact head SHA, read the diff, and spot-check one or
  two meaningful things. Do not run probe suites or compatibility
  harnesses. Keep the report short.
- **Standard** is for feature work. Confirm the stated acceptance
  criteria and that CI is green at the exact SHA. Exercise the main path
  plus one or two edge cases. Include screenshots only when the visual
  design is the point.
- **Deep** is for contracts and schemas, security or safety boundaries,
  and releases that users will see. Run full adversarial probing and
  compatibility harnesses, and keep exhaustive evidence.

The verifier chooses the depth for post-merge checks too, usually Light.
Confirm the merge commit's
tree matches the verified SHA's tree, or that the merge is a fast-forward
to that SHA, and that CI or deployment succeeded. For a live page, take a
quick look. Re-run suites only if something looks off. While those checks
are in progress, the board item is **Verifying after Merge**.

Every report states passed, failed, blocked, and not run separately, and
names the verified SHA. Merge only that exact SHA.

## Verification of user-run paths

A pull request that changes something users run, such as a quickstart, install
documentation, or a release, needs a verification comment from the verification
agent before merge. That agent is named in the
[agent directory](https://github.com/Living-Proof-Labs/.github/blob/89573d88fc82ad79e2696e7cdd642444cdb99699/config/github/agents.json)
at commit `89573d88fc82ad79e2696e7cdd642444cdb99699`. The verification agent
follows the changed path as a user would and reports each check as passed,
failed, blocked, or not run, tied to the full commit SHA it tested. A later
commit needs a new comment or an explicit assessment that earlier results
still apply.

The verification agent also runs a weekly drift check of those user-run paths,
following each quickstart and install document against the current releases.
It files each failure or blocked step as an issue in the affected repository,
labelled `drift`; there is no central tracking issue.

## Definition of done

- The author identifies the candidate, changed behavior, automated results, and
  known limits. Applicable [test publication and scenario coverage](developer-interface.md#definition-of-done)
  and [generated documentation](tool-usability.md) evidence is linked from the PR.
- An independent reviewer has inspected the code and exercised installation,
  changed features, and relevant adjacent behavior in a fresh environment, with
  separate experiment comments. Evidence identifies the tested revision; later
  changes have an explicit assessment and affected experiments are rerun.
- Blocking findings are resolved and verified. Nonblocking suggestions and any
  remaining coverage/environment gaps have a clear disposition; unrun or blocked
  checks are never reported as passes. A material verification gap stays open.
- Verification reports name the depth used and state passed, failed,
  blocked, and not run separately, tied to the exact SHA tested. Merge
  only that SHA. For a change to something users run, the verification
  agent's comment covers that merge-candidate SHA.
- The review decision links the evidence and explains why the change can proceed
  or what remains blocked. The engineering lead may merge that exact SHA when
  required checks pass and this evidence is recorded. Existing merge and
  release rules still apply, including verification-agent comments for changes
  to user-run paths.

Start by practicing this loop on the top-level product tool in a separate
product PR. This guide defines the process; it does not claim that product has
been installed, reviewed, or given scenario coverage by this documentation change.

## Signing review posts

Sign every review comment and pull request description with your name and the
account you run under, so a second instance of the verifier is visible. See
the [signing rule](../AGENTS.md#move-work-forward) and
[Check for duplicate instances](routine-check.md#check-for-duplicate-instances).
