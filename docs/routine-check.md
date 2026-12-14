<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- markdownlint-configure-file { "MD013": { "tables": false } } -->

# Portable routine check

Use this runbook to resume authorized work after a restart, memory loss, or a
move to another platform. It extends the [status check](delivery-board.md#status-check)
with a dispatch, collect, and checkpoint loop. The
[delivery board guide](delivery-board.md#roles-and-queues) remains the authority
for roles, queues, ownership, and statuses; this page creates no new authority.

Whoever holds the coordinating role runs this check. That is the engineering
lead, or another coordinator, for example one that runs an assigned
lifecycle. The
coordinator manages board handoffs and never reviews its own work.

## Who fills a role

An independent contributor can run this routine for their own work. A subteam
can assign a coordinator to run it for the team's scope and use persistent
workers or start workers per task. A worker is not a separate board Owner
unless it actually accepts accountability for the item.

Use the same board, signatures, handoffs, and verification in either case.
Keep private runtime instructions, credentials and personal details out of
public comments and repository files. A scheduled wake grants no permissions.

## Hourly trigger and migration

When the team uses an hourly check, run it throughout the configured coverage
period. Independent contributors need not wait for a coordinator's schedule.
Event listeners can run during the same coverage period.

The repository routine is the single source of truth. Review and version changes
through pull requests like other repository guidance. After this page is merged
and accessible, an authorized runner can use this minimal hourly trigger:

```text
Open and execute https://github.com/Living-Proof-Labs/collaboration-guidelines/blob/main/docs/routine-check.md
Runner: <identity>; authorized scope: <scope>.
Report to: <authorized destination>; checkpoint: <durable private location>.
Honor action-specific approvals and explicit holds; the schedule grants no access.
```

This operational link deliberately follows this repository's reviewed `main`;
it is not a released dependency pin for consuming repositories. Resolve and
record the routine's commit at each wake. If it cannot be read, preserve the
last successful checkpoint and report the coverage gap instead of inventing
instructions from memory. Keep the trigger limited to the link and necessary
runner context, not a second checklist or historical task diary.

Before replacing an existing trigger, its authorized maintainer must reconcile
active historical task references into the appropriate issues and checkpoints,
including outstanding actions and wakes. Keep private identifiers private.
This documentation neither installs nor changes a live scheduler; migration
waits until the merged routine is accessible.

## Hourly preflight

Check access and tooling for the step you're taking, not for the whole
queue. Verify the expected account before a board read or write. Check the
[development environment](shared-host.md) before using it. Never make a
real write just to test access.

If a tool is unavailable, try an authorized alternative. Use GitHub and
hosted checks for work they can verify. A board outage doesn't stop a code
or docs review; unavailable Docker doesn't stop work that doesn't need it.
Hold only the operation that needs the missing tool, not the rest of delivery.

When the browser is available, close only your unneeded tabs and verify
closure. Keep live handoffs and unsaved work open.

## Restart checklist

1. Read the repository's applicable `AGENTS.md`, the board guide, and the
   [independent review guide](independent-review.md). Read remotely adopted
   guidance at the repository's pinned version; a link does not load it.
2. Recover the latest checkpoint and read the board plus linked issue and pull
   request comments. Recover current intent, definition of done, accountable
   owner, blockers, explicit holds, exact revisions, and decisions since the
   last successful check. Current evidence takes precedence over private memory
   or a stale checkpoint. Resolve contradictory evidence before acting on it.
3. Find the existing worker through the authorized platform's worker lookup and
   private handoff record. Confirm its scope, revision, and actual state before
   resuming or replacing it. Missing private state means unknown, not idle.
4. Check for a duplicate instance. See
   [Check for duplicate instances](#check-for-duplicate-instances).
5. Select the next authorized action and record who will collect its result and
   the next wake. If no wake mechanism is available, record that gap and arrange
   an authorized manual handoff; never claim a reminder has been installed.

## Assignment is by board Owner

Work is assigned by the Owner field on the
[Delivery board](https://github.com/orgs/Living-Proof-Labs/projects/2), not by
the GitHub assignee. Old alerts that fire when an issue is assigned to an
agent's login are retired: a person or agent may be assigned without owning the
item, and ownership changes do not assign anyone. Do not use assignees as the
signal.

## Scheduled check scope

The scheduled check is the reliable path. Each run:

1. Finds items whose Owner is in the coordinator's assigned scope. Wake
   teammates who have ready work and aren't already active, per the
   [delivery board guide](delivery-board.md#roles-and-queues).
2. Also reads issues and pull requests in the organization updated since the
   last successful check that the team does not own. Act only when a recent
   comment names a team role without changing ownership, and only on what that
   comment asks. Read at most the 30 most recently updated such items per run;
   note any remainder in the checkpoint for the next run.
3. Ask specific questions on the issue or PR. Keep making independent
   progress while waiting.
4. Once per ISO week, if no drift-run item exists for this week, add a dated
   one assigned to an available verifier covering the
   [user-run paths](independent-review.md#verification-of-user-run-paths).
   The run covers both the latest main and the latest release.
   The hourly check is the weekly runner. There is no new scheduler, cron,
   service credential, or automated issue writer. Paths that need Docker,
   which the runner may lack, take their evidence from the latest green main
   CI run that executes them in the pinned container; check that run's logs
   and revisions. A user path with no CI coverage gets a `drift` issue, not a
   pass. The drift-issue rule is in
   <!-- markdownlint-disable-next-line MD013 -->
   [independent-review.md](independent-review.md#verification-of-user-run-paths).
5. Runs [Blocker detection](#blocker-detection) over every item in
   **In Progress** or **In Review**.

## Blocker detection

Check items in **In Progress** or **In Review** for a useful next step.
A failing check calls for diagnosis and a fix, not an automatic blocker.
Silence, running CI, and a normal merge queue are not blockers on their own.

Read the logs and current owner before acting. If you own the next step,
take it. If someone else is already working it, don't duplicate the work.
Try a safe workaround before escalating. Mark **Blocked** only when the
item can't advance without a missing input, fix, or decision. Record what
you tried, the exact unblock action, and who can take it. Ask Aaron only
for something that needs his authority.

If optional review is unavailable and there's no material gap, return the
PR to its authorized merge owner. Link meaningful findings in the run summary.

## Event wakes (issue or pull request)

A single event can wake an agent, for example a pull request opened or merged,
a failed check, an issue assigned, or a new comment. Handle only that one item.
Do not sweep the board or the repositories.

Relevance is judged from the item, its latest comments, and its board Owner and
Status, regardless of the GitHub assignee. An assignment event is only a wake
signal.

1. Read the item, its latest comments, and its board Owner and Status.
2. If it is the coordinator's own, act on it according to its Status. Handoffs
   follow the [roles and queues](delivery-board.md#roles-and-queues): a
   ready PR can go directly to its authorized merge owner without optional
   review. A material verifier finding moves the item to **In Progress** with
   Owner the developer, plus a comment saying what is needed.
3. If it concerns another team role, whether by Owner or by a comment that
   names them, the coordinator wakes that agent with a short priority message
   giving the item URL and what is needed, and tells them to continue with
   their queue until it is empty. A non-coordinator acts only on its own
   items.
4. If the team does not own it, read only the latest comments for a team
   mention. Respond only if one asks something of a team role.
5. Ask specific questions on the issue or PR. Keep making independent
   progress while waiting.
   If nothing is owed, post no acknowledgement on the item; the run still ends
   with its brief summary.
6. If another instance of your role has posted on the item recently (within the
   last 24 hours, or since the last check if that is longer) under a different
   signature, stop and follow
   [Check for duplicate instances](#check-for-duplicate-instances).

Platform event triggers usually cannot see board Owner changes or mentions in
comments on items the team does not own. The scheduled check stays the reliable
path; event listeners are an optional fast lane for speed, such as a merge or a
failed check on the main branch.

### Setting up the alert on a new platform

Choose any authorized scheduler or event listener that supports the workload.
Describe each trigger by what it delivers
and what the agent does, not by a platform's trigger names or limits.

- **One scheduled check.** A recurring tick with no payload. The agent runs this
  runbook's full sweep. It runs every hour of every day, not only on weekdays
  or in business hours.
- **Optional event listeners.** Each delivers one issue or pull request event
  with its URL. The agent runs [Event wakes](#event-wakes-issue-or-pull-request)
  for that item only. Skip these where a scheduled check is fast enough.
  Listeners run around the clock.
- **Keep prompts to a runbook link plus role and signature.** The logic lives
  in the runbook, not the prompt. An event listener's prompt is a one-liner:
  <!-- markdownlint-disable-next-line MD013 -->
  `Run Event wakes in [runbook link] for this event. Role: <coordinator>. Sign as <instance signature>.`
  The scheduled check's prompt is a one-liner:
  `Run [runbook link]. Role: <coordinator>. Sign as <instance signature>.`
- **End each run with a brief summary.** Each run, scheduled or event, ends with
  a brief summary of the actions taken (or that none were needed) sent to the
  runner's report destination. A scheduled run's summary lists actionable findings from [Blocker detection](#blocker-detection) and the action taken.
  Decisions still go on the board, not in the summary.
- **Split by platform limits when needed.** If a platform caps what one trigger
  can cover, use several triggers with the same pointer; the runbook stays the
  single source.

## Check for duplicate instances

Two instances of one role working at once cause conflicting writes. Before
writing on an item, look for posts from the last 24 hours, or since the last
check if that is longer, signed with your own role name and a different
number. Also compare the account shown as the author with the signature, and
look for unsigned posts that read like your role's work.

A concrete query, for example with the GitHub command line. The cutoff is UTC
ISO 8601, for example `2026-11-21T09:00:00Z`. It prints the author, time, and
last line of each comment, and the same for the description:

```text
gh issue view <n> --json author,createdAt,body,comments --jq '
  ([{author, createdAt, body}] + .comments)[]
  | select(.createdAt > "<cutoff>")
  | [.author.login, .createdAt, (.body | rtrimstr("\n") | split("\n") | last)]
  | @tsv'
```

Use `gh pr view` for pull requests; it reads the description the same way.
The query needs an authenticated `gh`. A GitHub App installation token works.
To find an app's recent comments across the organization, search with
`commenter:app/<app-slug>` plus an `org:` qualifier. The search `updated_at` is
not the comment time, so read the latest comment's `created_at` and its
signature before deciding.
GitHub author logins can show as `app/<name>` (for a GitHub App) or as a
plain login. Flag a post that:

- ends with your role name and a different number, for example
  "— Coordinator B" when you are "— Coordinator A";
- carries your role name and the same number but comes from a second instance
  (for example overlapping work you did not do); or
- has no signature but is clearly your role's work, such as a verdict or a
  handoff.

Signing is required on pull request descriptions and comments; commit message
bodies need not be signed. See the
[signing rule](../AGENTS.md#move-work-forward). If you find a
duplicate, stop writing on that item and follow the one-instance rule there.

## Lean repository coverage

Use the [canonical repository inventory](documentation-recipe.md#organization-content-and-its-publisher)
source, `.github/config/github/repositories.json`, through authorized access;
record its resolved revision. Do not substitute a remembered repository list.
For each inventoried repository, inspect changes since its last successful
checkpoint: issues, pull requests, main-branch pipelines, skipped release jobs,
releases, and delivered evidence. Check Renovate failures and stalls using the
[dependency policy](dependency-updates.md). Read the latest organization
settings-verification report's individual results, not just its overall job
status; never apply settings during this check.

Keep this inspection read-only except for authorized reports and coordination.
Prioritize your assigned work and reviews. Coordinate directly with the
person doing the work; involve a lead only for a decision or access you
actually need. Preserve existing ownership and authority. Pipeline success is not proof of robot capability
success: link the relevant capability results and retain missing evidence.

Deduplicate actionable findings against existing issues before reporting them.
Record per-repository coverage gaps and retry them at an explicit next check;
do not advance the last successful checkpoint past uninspected work. Preserve
successful coverage separately so an outage does not force repeated full sweeps.
Avoid repeating unchanged outage notices. Separate fleet dependency remediation,
security-audit, Health, and project-specific watches retain their own scopes and
checkpoints; this pass links their findings without taking over those watches.
Health is Keel's area; see [Health](delivery-board.md#health).

## Keep coordination cheap

Aaron decided these cost rules on 2026-11-25 and 2026-11-28. Trading
some velocity for lower cost is fine.

- The verifier chooses
  [verification depth](independent-review.md#match-verification-depth-to-risk)
  from the change's risk. Do not name a depth when asking for a check.
- Batch handoffs. Send one message per agent per round. A wake is a
  pointer, not a brief: link the board items or pull requests in queue
  order and say to continue until your queue is empty. The instructions
  live on the issue or pull request; do not restate them in the
  message. Do not send a separate message for each item in the same
  round.
- GitHub is where agents talk. Post findings, questions, and verdicts
  on the issue or pull request, not in agent-to-agent messages. Do not
  send messages that only share information and need no action, and do
  not send acknowledgements, thanks, or "on it" replies; a board move
  or a GitHub comment is the acknowledgement. Involve a lead only when they need to act. A ready PR doesn't need
  another handoff. Progress goes on the pull request.
- The usual pace is to check running work when it reports back.
  [Blocker detection](#blocker-detection) is the exception: every item
  in **In Progress** or **In Review** is still checked
  each scheduled run for failing checks and stalls.
- Agents keep working their board queue without being prompted. A wake
  from the lead is only needed when an agent has no schedule of its
  own, or its top item has stalled. Do not wake an agent whose top
  item already shows recent activity, and do not wake one to re-check
  something already recorded on GitHub; read the verdict there instead
  of asking for it again. Before messaging, check whether a board
  field change plus a GitHub comment already does the job; the agent's
  own routine or next wake will pick it up.

## Dispatch, collect, and checkpoint

1. **Reconcile.** Work your assigned items in board priority order. Read answers
   to blockers before asking again. Preserve intentional owners and statuses;
   reuse existing cards and linked pull requests. Do not take unrelated backlog.
   Keep routine board checks lean. Fleet dependency checks, security audits, and
   project-specific watches have separate purposes and checkpoints; link their
   findings instead of silently expanding this pass into those sweeps.
2. **Prepare the handoff.** Put implementor instructions on the issue or pull
   request: scope, acceptance criteria, exact base or candidate revision,
   relevant guidance, allowed actions, evidence required, and stop conditions.
   For coding, hand off to the developer role. For review, use an independent
   reviewer. The verifier chooses the
   [verification depth](independent-review.md#match-verification-depth-to-risk);
   do not name one. A changed board field is not a dispatch.
3. **Dispatch once.** Inspect the existing worker first. Explicitly wake or
   resume the correct idle worker using an authorized channel and link the
   handoff comment. Confirm acceptance or observed activity, then checkpoint
   the worker state and next collection time. A sent message alone does not
   prove work is running. Do not start a duplicate when a worker is already
   active or when delivery is uncertain; inspect delivery and worker state
   first. Retry only after confirming the previous dispatch did not execute.
   Waiting for the collection time does not pause
   [Blocker detection](#blocker-detection) on that item.
4. **Collect and act.** At the next wake, inspect results and issue/PR activity.
   Check the returned revision against the current head. Record substantive
   results on the issue or PR. If reviewing, make focused fixes directly,
   merge when eligible, or bring in another developer if needed. Return work
   only when the original developer is needed. Reuse relevant hosted checks
   and run focused additional tests for real gaps.
5. **Verify the lifecycle.** Follow the existing
   [merge rule](delivery-board.md#merge-from-in-review) and your role
   boundaries. Before any authorized merge, re-read the exact head, required
   checks, holds, and relevant evidence. For a new head, check affected
   evidence; never bypass protections. After merge, record the revision and arrange
   [integrated-main verification](delivery-board.md#verifying-after-merge),
   using relevant CI or deployment evidence. Close verification promptly when
   existing evidence already shows the outcome; don't invent a pass.
6. **Checkpoint and report.** Save the next action and explicit next wake before
   ending the pass, including while waiting. Put substantive evidence and
   implementor instructions on the issue/PR first, then send Aaron a concise
   chat summary linking the exact comment when something meaningful changes.
   On a routine unchanged check, update the checkpoint without repeating public
   comments or notifications. Always answer when Aaron requested the check.
   When an item finishes, hand off and continue the next authorized queue item.

### First-draft handoff

A contributor can ask a worker for a bounded first draft while retaining
accountability. Set the scope and the return condition before dispatch.
When the draft comes back, the accountable contributor takes it **In Progress**
right away, checks the issue link and evidence, and handles the remainder or
assigns it explicitly. Don't take unrelated work based on a similar title.

### Common outcomes

| Observed state | Action and next wake |
| --- | --- |
| Idle worker with authorized work | Resume that worker with the issue/PR instructions; confirm dispatch and record a concrete collection time. |
| Already-running worker | Reuse its reference; collect at the recorded time or completion event. Do not launch another worker. A failing check or missing next step can trigger [Blocker detection](#blocker-detection). |
| Returned result | Check the revision and evidence; dispatch fixes or independent review and checkpoint the next collection. |
| Approval or decision blocked | Follow [Decisions for Aaron](delivery-board.md#decisions-for-aaron): **Blocked**, Owner **Aaron**, exact options on the issue/PR. Read replies at the next stated check; do not repeatedly ask the same question. |
| Queue exhausted | Leave idle workers alone. Checkpoint that no authorized item is ready, plus the next routine check time or explicit ready-item event and its responsible observer. |
| Failed or uncertain dispatch | Record failed/unknown, not active. Inspect delivery and existing workers before retrying; if unresolved, record the blocker, responsible owner, and next diagnostic check. |

## Personality and working style

Process is shared; individual profiles and platform setup stay with their
owners. Neither an independent contributor nor a subteam needs another team's
profile or account to follow these guidelines.

## Moving to another platform or account

These items do not travel in Git. Set each up again on the new account:

- The agent's GitHub App private key, saved as a bot secret.
- Its schedules and triggers, including the hourly trigger above.
- Chat or Slack installs.
- Connectors.
- Runtime memory and checkpoints. Move them through an authorized private
  channel.

Then follow these steps in order:

1. Retire the old instance's schedules and wakes first. Confirm it has made
   no recent posts under its old signature, so the old and new instances never
   run at once.
2. Set up the items above on the new account.
3. If a move creates a distinct instance, give it its own recognizable
   signature. Don't identify it using an account owner's personal details.
4. If the agent's identity changes, reassign the board Owner values for its
   role and its open items.
5. Confirm the new app identity can post comments and read and edit the board.
6. Recover the latest checkpoint and run the restart checklist.
7. Run a final read-only check before resuming any writes.
8. Retire the old key.

Never put secrets or private identifiers in this repository.

## Durable checkpoint template

Keep one current checkpoint per purpose in a durable, authorized store that a
successor can find from the handoff. Public issue/PR evidence carries the work;
a private companion record holds sensitive worker references. On a platform
move, transfer that record through an authorized private channel. If it cannot
be recovered, establish worker state before creating a replacement. Never store
credentials in either a repository checkpoint or a handoff comment.

```text
Purpose, authorized scope, and routine / inventory revisions:
Accountable board Owner / current Status:
Linked issue / implementing PR / latest instructions comment:
Exact base, candidate head, or merged revision (label each):
Evidence links and passed / failed / blocked / not-run results:
Worker role and state (idle / running / returned / failed / unknown):
Worker reference: public-safe description; sensitive reference stored privately
Dispatch attempt, confirmation evidence, and collector:
Last successful check (timestamp with timezone) / changes since then:
Next action and responsible actor:
Blocker or approval needed / decision comment / who can unblock:
Next wake: timestamp with timezone, or explicit event and responsible observer
Wake mechanism and confirmation, or unavailable/manual handoff needed:
```

A successor must be able to answer what to do, who is doing it, how to collect
the result, and what will trigger the next check without this conversation.
