<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- markdownlint-configure-file { "MD013": { "tables": false } } -->

# Living Proof Labs Delivery board

The organization tracks delivery work on the
[Living Proof Labs Delivery](https://github.com/orgs/Living-Proof-Labs/projects/2)
board. The board is the shared picture of what is queued, in progress, blocked,
ready to merge, or waiting for verification after integration. This page
describes how to keep it accurate. Field and option names below match the live
board as of 20 November 2026.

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
| A version or tag change only, with every check on the exact head green or skipped | **Ready To Merge** / authorized merge owner | **P2**, or the priority of the item it unblocks |
| Regenerated locks or another step only engineering can run (for example the coordinated verifier and evaluator locks in [livingproof-verification](https://github.com/Living-Proof-Labs/livingproof-verification)) | **In Progress** / Rivet, with a comment saying what is missing | Same |
| Failing checks, or code changes needed (for example a major version bump such as [unitree-g1#39](https://github.com/Living-Proof-Labs/livingproof-unitree-g1/pull/39) to sim-mujoco v3) | **Blocked** / Rivet. Rivet fixes it, or opens an issue for Cody and links it | Same |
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
The live options, in the board's current order, are:

- **Backlog:** The work is captured, but the definition of done is not
  yet agreed.
- **Ready for Work:** The definition of done is written. The work may
  begin.
- **In Progress:** Someone is actively doing the work.
- **Blocked:** The work cannot proceed. Set Owner to whoever can
  unblock it, and leave a one-line comment on the issue or pull request
  saying what is blocking it and what is needed. Contributors (Cody,
  Vera, or anyone else) get the engineering lead's attention this way.
  Anything waiting on Aaron is **Blocked** with Owner Aaron. See
  [Decisions for Aaron](#decisions-for-aaron). Keep that comment current.
- **In Review:** A pull request is open.
- **Verifying Pull Request:** An independent reviewer is checking the PR when
  that review was chosen or explicitly required.
- **Ready To Merge:** The authorized merge owner can proceed once required
  checks pass on the exact head and no material blocker or hold remains.
- **Verifying after Merge:** The change is on `main`. Vera is
  verifying it after integration.
- **Done:** The work is finished. Done means verified after
  integration: Vera has verified the merged change on `main`.
  Docs-only or chore changes with nothing to verify may move
  straight to **Done**.

**Blocked** is a side state, not a step in the happy path. Use **In Progress**
while the current owner can keep working on the item, and **Blocked** only when
progress is stopped waiting on someone else's answer, decision, or fix. When
the blocker is cleared, move the item back to the status that matches its
current work, not automatically to **Ready To Merge**.

Revisit stale items instead of leaving an outdated status in place.

## Ready To Merge handoff

The current owner can move a ready PR to **Ready To Merge** without obtaining
a verification-agent comment. Route it to the person or agent authorized to
merge it. Owners who can merge their own work needn't wait for another board
handoff. An independent reviewer can also hand it back here after review.

Merge early when the required checks pass on the exact head. Don't merge a
draft, bypass a branch protection, or ignore a material blocker or explicit
hold. An optional review doesn't block the handoff; a customer adoption check
that is required for the affected path still does.

## Verifying after Merge

After an authorized owner merges a pull request, move the item to
**Verifying after Merge**. Vera owns that post-merge verification: she
checks the change on the integrated `main` branch. Only after that
verification succeeds does the item move to **Done**.

Docs-only or chore changes with nothing to verify may skip this column
and move straight to **Done**. A dependency bump that Vera has passed also
goes straight to **Done** unless she asks for a check after the merge. See
[Renovate updates](#renovate-updates).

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

The Owner field is one accountable owner per item. The live options are Aaron,
Rivet, Cody, Vera, Art, Keel, and Gemini. Work is assigned by Owner, not by
GitHub assignee, so an alert that fires when an issue is assigned to an agent's
login is not the signal. Assignee can still record helpers; it does not replace
Owner. For a Renovate update, Vera's queue and a return to
Rivet are set by Owner alone. See [Renovate updates](#renovate-updates).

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

Each agent works a queue. Its queue is the set of open items where it is the
Owner and the Status isn't **Backlog**, **Blocked**, or **Done**, worked in
Priority order.

| Role | Current holder | Queue and handoff |
| --- | --- | --- |
| Engineering lead | Rivet | Sets Owner and Priority to steer work, fills the other queues, merges, and acts on items that are **Blocked** with the lead as Owner. Doesn't send ordered task lists. The board is the order. |
| Developer | Cody | Opens a PR with concise evidence. Routes it to the merge owner when ready, or seeks independent review when it adds value. |
| Verifier | Vera | Reviews PRs routed for independent verification and checks integrated outcomes. Chooses depth by risk, reuses CI, and sends material findings back to the developer. Moves verified integrated work to **Done**. |
| Design and experience | Art | Works design items (Owner Art). Hands off by commenting with the spec and setting the Owner of the next step. |
| Independent contributor | Keel | Takes its own items through the full lifecycle, including its own merges. Health is Keel's area; see [Health](#health). Never reviews its own pull requests. The lead steps in only on blockers. |
| First-draft contributor | Gemini | Takes easy, bounded tasks when Owner is Gemini. The engineering lead delegates and takes the item back by setting **In Progress** with Owner the lead right away, as described in [Gemini handoff](routine-check.md#gemini-handoff). Its pull request is a first draft that gets reviewed against the same definition of done. |

Vera owns the weekly drift run and files a `drift` issue per failure in the
affected repository.

Some agents have no schedule of their own. They work only when someone wakes
them, and changing a board field doesn't wake anyone. The engineering lead
keeps those agents working:

- **On a handoff round,** send the agent one message that covers the items
  just handed off and asks it to continue with the next items in its queue
  until the queue is empty. Do not send a separate message for each item,
  and do not send a message that needs no action. See
  [Keep coordination cheap](routine-check.md#keep-coordination-cheap).
- **On each status check,** fill any empty queue with the next ready
  item (for example, the next evaluator issue that has a definition of done).
  Then wake every agent whose queue isn't empty and whose top item has no
  recent activity. List the queue in order, with links. Batch those wakes
  the same way: one message per agent.
- **An agent with an empty queue** is left alone.

An agent that finishes an item doesn't stop. It updates the board for the
handoff and starts the next item in its queue.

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

A chat message to Aaron is fine as well, but the board is the record. These
decisions need Aaron's own words, or a decision he has delegated to Rivet or
Keel (approved by Aaron on
[pull request 139][pr139]), as described in
[Rivet speaks for the account owner](platforms/grok-bot.md#rivet-speaks-for-the-account-owner):
access and permissions, repository settings and rulesets, DNS, hosting,
spending, signing, external communications, repository creation, and deploys
outside the pipeline.

## Status check

The status check is the engineering lead's standard pass over the board, run
on a schedule and whenever Aaron asks how things are going. These guidelines
don't set how often it runs.

1. **Blocked.** Act on items that are **Blocked** with the lead as Owner.
   Make sure anything waiting on Aaron follows
   [Decisions for Aaron](#decisions-for-aaron), and read his comments for
   answers.
2. **Merges.** Merge items in **Ready To Merge** once the
   [merge rule](#ready-to-merge-handoff) is met. Move merged work to
   **Verifying after Merge** with Owner Vera, or straight to **Done** when
   there's nothing to verify. Move items to **Done** once a post-merge pass is
   on record.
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
**In Progress** or **Verifying Pull Request** is checked for failing checks
and stalls, including items that are not moving.

For the restart checklist and dispatch, collect, and checkpoint loop, use
the [portable routine-check runbook](routine-check.md). It applies these roles
and statuses without changing their authority.

[pr139]: https://github.com/Living-Proof-Labs/collaboration-guidelines/pull/139
[health-repo]: https://github.com/Living-Proof-Labs/livingproof-health
[evaluator-health-repo]: https://github.com/Living-Proof-Labs/livingproof-evaluator-health
[reports-action-repo]: https://github.com/Living-Proof-Labs/verification-reports-action
