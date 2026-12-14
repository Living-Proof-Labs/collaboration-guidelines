<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- markdownlint-configure-file { "MD013": { "tables": false } } -->

# Living Proof Labs Delivery board

The organization tracks delivery work on the
[Living Proof Labs Delivery](https://github.com/orgs/Living-Proof-Labs/projects/2)
board. The board is the shared picture of what is queued, in progress, blocked,
in review, or waiting for verification after integration. This page describes
the intended workflow and how to keep the board accurate.

## Capture every piece of work

Every piece of work has an issue, or a draft item when no repository issue
exists yet, on this board. Open a pull request only for work that already has a
board item, and link the pull request to that issue so the board's linked pull
requests field stays complete. A pull request that only partly finishes an
issue uses `Refs #N` in its description, not `Closes #N`. The merge queue
uses merge commits, so a `Closes` keyword in the description or in a
commit message can auto-close an issue that is not finished. If that
happens, reopen the issue.

A dependency bump is the exception. The Renovate pull request itself is the
board item. That exception applies only to dependency bumps. When a bump
becomes engineering work, open an issue and link the pull request to it.
Triage is described in [Renovate updates](#renovate-updates).

Write the definition of done before work starts. Move an item to
**Ready for Work** only when that definition is written and agreed. Do not
start implementation from **Backlog**.

Dependency Dashboard issues stay off the board. Broader dependency automation
remains in
[#19](https://github.com/Living-Proof-Labs/collaboration-guidelines/issues/19).

## Renovate updates

The [status check](#status-check) adds each open Renovate pull request
in the
organization that is missing from the board, including pull requests that were
already open. A pull request already on the board stays a single card. The
check covers every repository.

The status check sets Status, Owner, and Priority only when the card is first
added. After that, it keeps a Status or Owner that someone set on purpose.

| What the update needs | Status / Owner | Priority |
| --- | --- | --- |
| A version or tag change only, with every check on the exact head green or skipped | **In Review** / authorized merge owner | **P2**, or the priority of the item it unblocks |
| Regenerated locks or another step only engineering can run (for example the coordinated verifier and evaluator locks in [livingproof-verification](https://github.com/Living-Proof-Labs/livingproof-verification)) | **In Progress** / responsible contributor, with a comment saying what is missing | Same |
| Failing checks, or code changes needed (for example a major version bump such as [unitree-g1#39](https://github.com/Living-Proof-Labs/livingproof-unitree-g1/pull/39) to sim-mujoco v3) | **Blocked** / contributor who can unblock it; link follow-up work | Same |
| Superseded by a newer Renovate pull request, or a duplicate | Closed with a comment, then **Done** | None |

Same means the priority in the first row. None means the item has no priority.
Closed means close the pull request with a comment, then move the card to
**Done**.

Don't duplicate green checks for each routine bump. Use the configured merge
queue and required checks. For a repeated or higher-impact update, inspect the
first affected consumer and reuse that evidence where it applies. Route a bump
for independent verification when it has a material compatibility risk or
when an affected consumer lacks meaningful coverage. Keep failing required
checks and material blockers visible on the board.

## Status

Use the board's Status field and keep it current when the work changes state.
Use these statuses for the delivery flow:

- **Backlog:** The work is captured, but the definition of done is not
  yet agreed.
- **Ready for Work:** The definition of done is written. The work may
  begin.
- **In Progress:** Someone is actively doing the work.
- **Blocked:** The work cannot proceed. Set Owner to whoever can
  unblock it, and leave a one-line comment on the issue or pull request
  saying what is blocking it and what is needed.
  Anything waiting on Aaron is **Blocked** with Owner Aaron. See
  [Decisions for Aaron](#decisions-for-aaron). Keep that comment current.
- **In Review:** A pull request is open. Review, verification, and merge happen
  from this status; use Owner and a PR note for any actual handoff.
- **Verifying after Merge:** The change is on `main`; the assigned contributor
  is checking the integrated outcome.
- **Done:** The work is finished. Done means verified after
  integration: the relevant outcome on `main` or in the release was checked.

**Blocked** is a side state, not a step in the happy path. Use **In Progress**
while the current owner can keep working on the item, and **Blocked** only when
progress is stopped waiting on someone else's answer, decision, or fix. When
the blocker is cleared, move the item back to the status that matches its
current work, ordinarily **In Review** if its pull request is open.

Revisit stale items instead of leaving an outdated status in place.

## Merge from In Review

A developer can carry their own branch from first commit to merge. When
another developer accepts a review request, they own moving the PR forward.
They fix what they can directly on the branch, then merge when required checks
pass on the exact head and no material blocker or hold remains. If they need
another perspective or an authorized merger, they bring that person in and
state what they need. Don't send a fix back to the author if the reviewer can
make it safely in scope. Use the normal protected merge path; no separate
readiness status or verification-agent comment is needed.

Prefer auto-merge rather than waiting to click Merge. When the PR is ready
and only required checks are pending, enable auto-merge or use the configured
merge queue, as the repository supports. Do not queue a draft or a held PR.
Reassess if the head changes materially, a check fails, or a hold appears.

- **Approve and merge:** Move directly to **Verifying after Merge** and check
  the integrated outcome.
- **Changes needed:** Return the item to **In Progress** with the implementer
  as Owner. Leave a PR note with what needs to change.

Approval here is the decision that the change can proceed under the merge
criteria, not an additional sign-off requirement.

Don't merge a draft, bypass a branch protection, or ignore a material blocker
or explicit hold. A required customer acceptance check still needs to pass.

## Verifying after Merge

After an authorized owner merges a pull request, move the item to
**Verifying after Merge**. The Owner checks the integrated outcome or assigns
that check to a contributor. Move to **Done** once that verification succeeds.

For a docs-only change or routine dependency update, this can be a quick
check of the relevant green run or published page. Close it promptly when
that evidence already establishes the outcome.

Post-merge verification is a smoke check, not a routine repeat of the
pre-merge review. Confirm that the intended change landed on
`main` and check the integration evidence relevant to its intended outcome,
such as the main-branch checks, release or deployment record, and a brief
check of the affected live behavior. Record the revision, evidence, and
result. Expand the check when an integration change or finding warrants it.
The verifier chooses the depth for post-merge checks, usually Light; see
[independent review](independent-review.md#match-verification-depth-to-risk).

If the original outcome is delivered and the smoke check passes, track a
separately fixable finding in a small linked issue on Delivery. Include the
evidence, an accountable Owner, and a testable definition of done. Link the
original issue or pull request and the follow-up in both directions. Do not
reopen correctly delivered work or leave it in this column solely to track
that follow-up. For example, a delivered report migration and a stale link
in a separate publisher can have separate delivery items.

If the intended outcome did not land, remains incomplete, or an explicit
acceptance gate still fails or is outstanding, keep the original work open
or **Blocked**, with the missing outcome or gate recorded. Filing a follow-up
does not turn a failed smoke check into a pass. Explicit holds, merge
protections, permissions, and release rules still apply.

## Owner and Priority

The Owner field is one accountable contributor per item. Use the board's
current Owner options. Assigning someone in GitHub can record a helper or
notify them, but does not replace board ownership.

Priority is **P0 - High**, **P1 - Medium**, or **P2 - Low**. Aaron or Keel
set it, except when the status check first adds a Renovate pull request. See
[Renovate updates](#renovate-updates).

Every post an agent writes carries its signature, so two instances of one role
are visible on the board. See the
[signing rule](../AGENTS.md#move-work-forward) and
[Check for duplicate instances](routine-check.md#check-for-duplicate-instances).

## Keep the board current

Update Status and Owner when responsibility or state changes. Name the blocker
on blocked items with a one-line comment that says what is needed, so whoever
owns the item can act on it. Revisit items that haven't moved. The engineering
lead keeps the board current through the
[status check](#status-check).

## Roles and queues

People and agents can work independently or in subteams. An independent
contributor carries their own issue and PR through implementation, merge
where authorized, and post-merge verification. Independent review, when
useful, comes from someone other than the implementer. No central handoff is
required for ordinary work.

A subteam can choose a coordinator or divide implementation, design, review,
and verification. Use one Owner per item. Make each handoff explicit: update
the Owner and Status, link the relevant PR or evidence, and say what the next
person needs to do. A board move alone may not notify the person.

On a handoff round, batch notifications by recipient. Distinct contributors
or subteams can work concurrently on separate items. Coordinate before
working on the same issue or branch; don't send the same task to two workers.

Assign the weekly drift check to an available verifier. File a `drift` issue
per failure in the affected repository.

## Health

Health is Keel's area. Keel owns the Health repositories
([livingproof-health][health-repo] and
[livingproof-evaluator-health][evaluator-health-repo])
and the Health web views, and merges Health pull requests himself,
with Codex. A review from Keel's Codex counts as
[independent review](independent-review.md). The rest of the team stays
out of those Health repositories and Health web views.

The
[verification-reports-action][reports-action-repo]
repository only bumps its Health evaluator reference; it does not
change Health itself. The team still owns everything else on a
published report: the Action, the report pages, and the other
evaluators. A Health card on a published report, for example a G1
report, does not make that report Keel-only.

## Decisions for Aaron

Aaron works from the board when he has time, not on a fixed schedule. Anything
that needs him has to be visible there:

1. Set the item to **Blocked** with Owner **Aaron**. If there's no issue yet,
   file one and add it to the board.
2. Comment on the issue or pull request with exactly what he needs to decide
   or do, ideally as short options he can answer in a reply.
3. Read his issue comments before asking again. He often answers there.
   Once he has answered, move the item back into the flow with the right
   Owner.

A chat message to Aaron is fine as well, but the board is the record.
Owner decisions stay with Aaron or a delegate acting within recorded
authority. This includes access and permissions, repository settings and
rulesets, DNS, hosting, spending, signing, external communications,
repository creation, and deploys outside the pipeline.

## Status check

The status check is the engineering lead's standard pass over the board, run
on a schedule and whenever Aaron asks how things are going. These guidelines
don't set how often it runs.

1. **Blocked.** Act on items that are **Blocked** with the lead as Owner.
   Make sure anything waiting on Aaron follows
   [Decisions for Aaron](#decisions-for-aaron), and read his comments for
   answers.
2. **Merges.** Merge eligible items [from In Review](#merge-from-in-review).
   Move merged work to **Verifying after Merge** with its verification owner.
   If changes are needed, return it to **In Progress** with a PR note.
3. **Queues.** Fill empty queues and wake idle agents, as described in
   [Roles and queues](#roles-and-queues).
4. **Renovate.** Add open Renovate pull requests that are missing from the
   board. See [Renovate updates](#renovate-updates).
5. **Hygiene.** Fix missing owners, missing priority, stale items, and
   statuses that no longer match the work.
6. **Report.** Tell Aaron what changed that he'd care about: merges and
   releases, milestones, new decisions waiting on him, and agents that didn't
   respond after being woken. When Aaron asked, always answer, even if the
   answer is that nothing changed. On a schedule, stay quiet when nothing
   changed.

Keep the check lean. Read the board and the comments on items that are
moving, rather than sweeping every repository. The exception is
[Blocker detection](routine-check.md#blocker-detection): every item in
**In Progress** or **In Review** is checked for failing checks
and stalls, including items that are not moving.

For the restart checklist and dispatch, collect, and checkpoint loop, use
the [portable routine-check runbook](routine-check.md). It applies these roles
and statuses without changing their authority.

[health-repo]: https://github.com/Living-Proof-Labs/livingproof-health
[evaluator-health-repo]: https://github.com/Living-Proof-Labs/livingproof-evaluator-health
[reports-action-repo]: https://github.com/Living-Proof-Labs/verification-reports-action
