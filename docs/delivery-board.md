<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- markdownlint-configure-file { "MD013": { "tables": false } } -->

# Living Proof Labs Delivery board

The organization tracks delivery work on the
[Living Proof Labs Delivery](https://github.com/orgs/Living-Proof-Labs/projects/2)
board. The board is the shared picture of what is queued, in progress, blocked,
in review, or waiting for verification after integration. This page describes
the intended workflow and how to keep the board accurate.

## Capture every piece of work

Track delivery work with an issue or draft item. For a small change, open the
PR and link its tracking item in the same pass; no prior board approval is
needed. Agree on scope first only when it is genuinely ambiguous; otherwise open
a draft PR and iterate.
A partial PR uses `Refs #N`, not `Closes #N`. The merge queue uses merge
commits, so a closing keyword in the description or in a commit message can
close unfinished work. If that happens, reopen the issue.

A dependency bump is the exception. The Renovate pull request itself is the
board item. That exception applies only to dependency bumps. When a bump
becomes engineering work, open an issue and link the pull request to it.
Triage is described in [Renovate updates](#renovate-updates).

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
| A failure or code change the owner can address | **In Review** if the reviewer is fixing the PR; **In Progress** if the developer is fixing it | Same |
| A required step has no safe workaround and needs an outside action | **Blocked** / name the missing action and who can resolve it | Same |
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
- **Ready for Work:** The scope is clear. This status is useful for queuing
  work, not a prerequisite for starting a small change.
- **In Progress:** Someone is actively doing the work.
- **Blocked:** The work cannot proceed. Set Owner to whoever can
  unblock it, and leave a one-line comment on the issue or pull request
  saying what is blocking it and what is needed.
  For a decision only Aaron can make, see
  [Decisions for Aaron](#decisions-for-aaron).
- **In Review:** A pull request is open, or a customer-facing feature or fix is
  verifiable on its origin repository, ready to be deployed to and reviewed on
  [release-qualification][release-qualification-repo], and once accepted,
  included in the release notes of a
  [verification-report-template][template-repo] pull request with direct links
  to the live qualification report demonstrating it. Review, verification,
  merge, and qualification through the template happen from this status; use
  Owner and a pull request note for any actual handoff.
- **Verifying after Merge:** The change is on `main` for work that does not ship
  through [verification-report-template][template-repo], or the
  [verification-report-template][template-repo] pull request has merged and
  the assigned contributor is checking the integrated outcome heading to
  customers.
- **Done:** For a customer-facing feature or fix, **Done** means it is merged
  into [verification-report-template][template-repo] heading to customers (not
  merely merged or released in its origin repository) and verified on the
  template merge. For internal work that does not ship through
  [verification-report-template][template-repo], **Done** means the integrated
  outcome on `main` or in the release was checked.

**Blocked** is a side state, not a step in the happy path. Use **In Progress**
while the current owner can keep working on the item, and **Blocked** only when
no safe next step can advance the item. When
the blocker is cleared, move the item back to the status that matches its
current work, ordinarily **In Review** if its pull request is open.

Revisit stale items instead of leaving an outdated status in place.

### Customer delivery through the template

For a customer-facing feature or fix, an origin repository merge or release
alone does not mark the work **Done**. Keep the item open and in **In Review**
so [Blocker detection](routine-check.md#blocker-detection) continues to watch
it until it is merged into [verification-report-template][template-repo]
heading to customers:

- **Qualify and open a template pull request without asking:** Opening a
  [release-qualification][release-qualification-repo] update and a
  [verification-report-template][template-repo] pull request for a ready
  feature is always a yes. Do not ask Aaron whether to qualify it or open a
  template pull request.
- **Link qualification proof in release notes:** Once accepted on
  [release-qualification][release-qualification-repo], include the change in
  the release notes of a [verification-report-template][template-repo] pull
  request with direct links to the live qualification report demonstrating it.
- **Track intentionally disabled features:** If a feature is intentionally not
  enabled in [verification-report-template][template-repo] yet, file a
  follow-up issue so the board still shows that the epic, feature, or fix is
  being delivered to the template.
- **Track upcoming template releases as stacked draft pull requests:** Track
  upcoming releases of ready features in
  [verification-report-template][template-repo] directly as
  **stacked draft pull requests** opened early rather than filing a separate
  template tracking issue. Multiple stacked draft pull requests may be open at
  once for logical release groups, even before final image versions are known.
- **Promote draft pull requests when qualified:** Keep each draft pull
  request's description updated as items progress (from origin repository, to
  the `livingproof` image, to
  [release-qualification][release-qualification-repo]), then flip it from draft
  to ready for review once exact versions pass
  [release-qualification][release-qualification-repo], with direct links to the
  live qualification reports and proof. Merge it into
  [verification-report-template][template-repo] heading to customers, verify
  the integrated template outcome, and then mark the work **Done**.

[release-qualification-repo]: https://github.com/Living-Proof-Labs/release-qualification
[template-repo]: https://github.com/Living-Proof-Labs/verification-report-template

## Merge from In Review

A developer can take their own branch to main. If another developer accepts
review, they improve the branch directly and merge it, or bring in someone
who can help. Return work only when the author is needed.

- **Approve and merge:** Prefer auto-merge or the configured queue. Required
  checks must pass on the exact head, with no material blocker or explicit
  hold. The approving reviewer follows CI and fixes failures until the PR
  passes and merges, or hands off a concrete blocker. For internal work or a
  merged [verification-report-template][template-repo] pull request, move
  straight to **Verifying after Merge**. For customer-facing work merged into
  its origin repository, keep the item in **In Review** until it is merged into
  [verification-report-template][template-repo].
- **Changes needed:** Return to **In Progress** with an Owner and a short note.

## Verifying after Merge

For customer-facing work that has only merged into its origin repository, keep
the item in **In Review** following
[Customer delivery through the template][customer-delivery]
rather than moving it here early.

[customer-delivery]: #customer-delivery-through-the-template

Once internal work merges to `main`, or once a customer-facing change merges
into [verification-report-template][template-repo], check the outcome on
`main`, in the release, or in the deployment, whichever the pull request was
meant to change. Reuse the pipeline evidence; a brief smoke check is usually
enough. Mark **Done** when it worked. Keep failed delivery open, and track
unrelated improvements in a linked follow-up.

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

The status check helps board owners see where they can move work forward.
A developer doesn't wait for this check to fix or merge an eligible PR.

1. **Blocked.** Act on items that are **Blocked** with the lead as Owner.
   Make sure anything waiting on Aaron follows
   [Decisions for Aaron](#decisions-for-aaron), and read his comments for
   answers.
2. **Merges.** Merge eligible items [from In Review](#merge-from-in-review).
   Keep customer-facing features and fixes in **In Review** until they are
   merged into [verification-report-template][template-repo]. For internal work
   or a merged [verification-report-template][template-repo] pull request, move
   merged work to **Verifying after Merge** with its verification owner. If
   changes are needed, return it to **In Progress** with a pull request note.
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
