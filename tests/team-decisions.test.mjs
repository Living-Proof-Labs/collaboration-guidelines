// SPDX-License-Identifier: Apache-2.0
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const read = (f) => readFileSync(join(root, f), 'utf8');
const section = (text, heading) => {
  const start = text.indexOf(`\n## ${heading}\n`);
  assert.notEqual(start, -1, `missing section: ${heading}`);
  const end = text.indexOf('\n## ', start + 1);
  return text.slice(start, end === -1 ? undefined : end);
};

test('shared ownership rules apply across repositories and contributors', () => {
  const agents = read('AGENTS.md');
  const board = read('docs/delivery-board.md');
  const runbook = read('docs/routine-check.md');
  const review = read('docs/independent-review.md');
  assert.match(agents, /same ownership and merge rules\s+to every repository and contributor/);
  const ownership = section(board, 'Owner and Priority');
  assert.match(ownership, /same ownership and\s+merge rules apply across repositories/);
  assert.match(ownership, /do not reserve\s+repositories for particular contributors/);
  assert.match(ownership, /Aaron or Keel\s+set it, except when the status check first adds a Renovate pull request/);
  for (const body of [agents, board, runbook, review]) {
    assert.doesNotMatch(body, /Health is Keel's area|Keel owns the Health|delivery-board\.md#health|Keel's Codex/);
  }
  assert.match(section(runbook, 'Lean repository coverage'),
    /security-audit, Health, and project-specific watches retain their own scopes/);
});

test('a separate agent or instance can provide independent review', () => {
  const review = read('docs/independent-review.md');
  assert.match(review, /independent reviewer \(a separate subagent or instance from the one that\s+wrote the code\)/);
  assert.match(review, /Review adds another developer's perspective, not another approval gate/);
});

test('cost rules batch handoffs and leave verification depth to the verifier', () => {
  const cost = section(read('docs/routine-check.md'), 'Keep coordination cheap');
  assert.match(cost, /Aaron decided these cost rules on 2026-11-25 and 2026-11-28/);
  assert.match(cost, /Trading\s+some velocity for lower cost is fine/);
  assert.match(cost, /Do not name a depth when asking for a check/);
  assert.match(cost, /one message per agent per round/);
  assert.match(cost, /A wake is a\s+pointer, not a brief/);
  assert.match(cost, /continue until your queue is empty/);
  assert.match(cost, /do not restate them in the\s+message/);
  assert.match(cost, /need no action/);
  assert.match(cost, /acknowledgements, thanks, or "on it" replies/);
  assert.match(cost, /a board move\s+or a GitHub comment is the acknowledgement/);
  assert.match(cost, /Involve a lead only when they\s+need to act/);
  assert.match(cost, /Progress goes on\s+the pull request/);
  assert.match(cost, /check running work when it reports back/);
  assert.match(cost, /\[Blocker detection\]\(#blocker-detection\) is the exception/);
  assert.match(cost, /GitHub is where agents talk/);
  assert.match(cost, /not in agent-to-agent messages/);
  assert.match(cost, /keep working their board queue without being prompted/);
  assert.match(cost, /Do not wake an agent whose top\s+item already shows recent activity/);
  assert.match(cost, /read the verdict there instead\s+of asking for it again/);
  assert.match(cost, /board\s+field change plus a GitHub comment already does the job/);
  const light = section(read('docs/independent-review.md'), 'Match verification depth to risk');
  assert.match(light, /\*\*Light:\*\*[\s\S]+?reuse\s+required CI/);
  assert.match(light, /Post-merge verification is usually a smoke check/);
  assert.doesNotMatch(light, /explicitly marked Deep/);
  assert.match(section(read('docs/delivery-board.md'), 'Roles and queues'),
    /On a handoff round/);
});

test('independent contributors and subteams share one delivery process', () => {
  const agents = section(read('AGENTS.md'), 'Move work forward');
  const roles = section(read('docs/delivery-board.md'), 'Roles and queues');
  const runbook = section(read('docs/routine-check.md'), 'Who fills a role');
  assert.match(agents, /Work independently or in subteams/);
  assert.match(agents, /one accountable Owner per item/);
  assert.match(roles, /No central handoff is\s+required for ordinary work/);
  assert.match(roles, /Independent review,[\s\S]+?someone other than the implementer/);
  assert.match(runbook, /An independent contributor can run this routine/);
  assert.match(runbook, /A subteam\s+can assign a coordinator/);
});

test('a partial pull request uses Refs, not Closes', () => {
  for (const [file, body] of [
    ['AGENTS.md', read('AGENTS.md')],
    ['CONTRIBUTING.md', read('CONTRIBUTING.md')],
    ['docs/delivery-board.md', section(read('docs/delivery-board.md'), 'Capture every piece of work')],
  ]) {
    assert.match(body, /[Uu]ses?\s+`Refs #N`/, file);
    assert.match(body, /not `Closes #N`/, file);
    assert.match(body, /reopen the\s+issue/, file);
    assert.match(body, /merge queue\s+uses merge\s+commits/, file);
    assert.match(body, /description or in a\s+commit message/, file);
  }
});

test('README excerpts point at real files and demo reports are labelled per repo', () => {
  const demo = /Each\s+component\s+repo\s+\(evaluators,\s+reporter,\s+verifier,\s+Action\)\s+may\s+publish\s+reports\s+from\s+mock\s+or\s+fixture\s+runs\s+that\s+demonstrate\s+its\s+own\s+part,\s+clearly\s+labelled\s+as\s+demo\s+data/;
  const robots = /[Rr]obot\s+repos'\s+reports\s+remain\s+real\s+runs\s+only/;
  const pullRequests = /Pull\s+requests\s+don't\s+publish\s+reports\s+to\s+the\s+main\s+site\.\s+They\s+attach\s+the\s+whole\s+built\s+HTML\s+site\s+as\s+a\s+workflow\s+artifact,\s+and\s+an\s+open\s+same-repository\s+pull\s+request's\s+preview\s+is\s+published\s+only\s+under\s+.pr\/<number>\/.\s+beside\s+main/i;
  const mainOnly = /No\s+branch\s+or\s+pull\s+request\s+can\s+change\s+the\s+main\s+manual's\s+content;\s+main\s+is\s+always\s+the\s+latest\s+release's\s+manual/i;
  const recipe = section(read('docs/documentation-recipe.md'), 'Consistent navigation');
  const releases = section(read('docs/releases.md'), 'Integration through released tags');
  const agents = read('AGENTS.md');
  assert.match(recipe, /Excerpts and links in a README point at real files/);
  assert.match(agents, /Excerpts and links in a README point at real files/);
  for (const [file, body] of [['docs/documentation-recipe.md', recipe], ['docs/releases.md', releases], ['AGENTS.md', agents]]) {
    assert.match(body, demo, file);
    assert.match(body, robots, file);
    assert.doesNotMatch(body, /never\s+show\s+fixture\s+or\s+mock\s+runs/, file);
  }
  for (const [file, body] of [['docs/releases.md', releases], ['AGENTS.md', agents]]) {
    assert.match(body, pullRequests, file);
    assert.match(body, mainOnly, file);
    assert.doesNotMatch(body, /only\s+main\s+publishes/i, file);
    assert.doesNotMatch(body, /deploys\s+to\s+the\s+main\s+site/i, file);
    assert.doesNotMatch(body, /no\s+reports\s+on\s+pull\s+requests/, file);
  }
});

test('consumers of evaluator results never know an evaluator by name', () => {
  const rule = section(read('AGENTS.md'), 'Keep evaluator boundaries');
  assert.match(rule, /Consumers of evaluator results \(verifier, reporter, Action\) never name, pin,\s+special-case or render a specific evaluator/);
  assert.match(rule, /Anything an evaluator shows, it\s+declares through the evaluator contract/);
  assert.match(rule, /If the contract can't express it,\s+change the contract/);
  assert.match(rule, /verifier only coordinates, runs and aggregates/);
  assert.match(rule, /reports declare only that evaluator/);
  assert.match(rule, /never which evaluator\s+gets one/);
  assert.match(rule, /dependency runs from evaluator to\s+reporter, never the other way/);
});

test('CI integrations stay thin wrappers over tested package code', () => {
  const doc = read('docs/developer-interface.md');
  const start = doc.indexOf('\n### Keep CI integrations thin\n');
  assert.notEqual(start, -1, 'missing section: Keep CI integrations thin');
  const rule = doc.slice(start, doc.indexOf('\n## ', start));
  assert.match(rule, /thin wrapper/);
  assert.match(rule, /simple calls into tested, shareable package code/);
  assert.match(rule, /Logic, comparisons and decisions live in that package,\s+with tests/);
  assert.match(rule, /written again\s+for every other platform/);
  assert.match(rule, /Delete the old coupling rather than rebuild it\s+in the wrapper/);
  assert.match(rule, /A reviewer flags new logic added to a CI wrapper/);
  assert.match(rule, /scripts\s+and tools in its own repository, and asks for it to move into the package/);
  const agents = section(read('AGENTS.md'), 'Use native tools and a consistent developer interface');
  assert.match(agents, /CI integrations, for example a GitHub Action, stay thin wrappers/);
  assert.match(agents, /A reviewer flags new logic added to a wrapper/);
  assert.match(agents, /or to the scripts\s+and tools in its own repository/);
  assert.match(agents, /docs\/developer-interface\.md#keep-ci-integrations-thin/);
});

test('published releases are never deleted; fix forward', () => {
  const release = section(read('AGENTS.md'), 'Release with consumers in mind');
  assert.match(release, /Never rewrite, retag, delete, or yank\s+a published version/);
  assert.match(release, /Fix\s+forward and publish a new version/);
  assert.match(release, /Unpublished drafts and candidates\s+aren't covered/);
  assert.match(read('CONTRIBUTING.md'), /Never delete or yank a\s+published tag, GitHub release, or artifact/);
  assert.match(read('docs/releases.md'), /registry images are never deleted/);
  assert.doesNotMatch(read('docs/releases.md'), /Historical cleanup requires/);
});

test('customer acceptance belongs at adoption, not every upstream merge', () => {
  const guide = read('docs/independent-review.md');
  const review = section(guide, 'Verification of user-run paths');
  const release = section(read('docs/releases.md'), 'Integration through released tags');
  const handoff = section(read('docs/delivery-board.md'), 'Merge from In Review');
  assert.match(review, /template or downstream\s+pin PR should exercise the published version/);
  assert.match(review, /If a merge directly ships the change to users/);
  assert.match(release, /template or downstream PR that moves the pin\s+to a published tag/);
  assert.match(handoff, /developer can take their own branch to main/);
  assert.match(handoff, /accepts\s+review, they improve the branch directly and merge it/);
  assert.match(handoff, /Prefer auto-merge or the configured queue/);
  assert.match(handoff, /approving reviewer follows CI and fixes failures/);
  assert.match(handoff, /passes and merges, or hands off a concrete blocker/);
  assert.match(handoff, /Required\s+checks must pass on the exact head/);
  assert.match(handoff, /material blocker or explicit\s+hold/);
});

test('repeatable checks run in CI and manual testing focuses on experience', () => {
  const agents = section(read('AGENTS.md'), 'Move work forward');
  const dev = section(read('docs/developer-interface.md'), 'Observable behavior and feature coverage');
  assert.match(agents, /Write deterministic tests in PR CI/);
  assert.match(agents, /Use manual testing for experience issues/);
  assert.match(dev, /deterministic pull request CI the default/);
  assert.match(dev, /fail without the fix and pass with it/);
});

test('customer-facing Done means merged into verification-report-template', () => {
  const board = read('docs/delivery-board.md');
  const status = section(board, 'Status');
  const bullet = (text, label) => {
    const match = text.match(new RegExp(`^- \\*\\*${label}:\\*\\*[\\s\\S]*?(?=\\n- \\*\\*|\\n\\n)`, 'm'));
    assert.ok(match, `missing bullet: ${label}`);
    return match[0];
  };
  const inReview = bullet(status, 'In Review');
  assert.match(inReview, /verifiable on its origin repository/);
  assert.match(inReview, /\[release-qualification\]\[release-qualification-repo\]/);
  assert.match(inReview, /release notes of a\s+\[verification-report-template\]\[template-repo\] pull request with direct links\s+to the live qualification report demonstrating it/);

  const verifyingBullet = bullet(status, 'Verifying after Merge');
  assert.match(verifyingBullet, /work that does not ship\s+through \[verification-report-template\]\[template-repo\]/);
  assert.match(verifyingBullet, /\[verification-report-template\]\[template-repo\] pull request has merged/);

  const done = bullet(status, 'Done');
  assert.match(done, /merged\s+into \[verification-report-template\]\[template-repo\] heading to customers/);
  assert.match(done, /not\s+merely merged or released in its origin repository/);
  assert.match(done, /verified on the\s+template merge/);
  assert.match(done, /For internal work that does not ship through\s+\[verification-report-template\]\[template-repo\]/);

  assert.match(status, /origin repository merge or release\s+alone does not mark the work \*\*Done\*\*/);
  assert.match(status, /Blocker detection/);
  assert.match(status, /always a yes\. Do not ask Aaron whether to qualify it or open a\s+template pull request/);
  assert.match(status, /intentionally not\s+enabled in \[verification-report-template\]\[template-repo\] yet, file a\s+follow-up issue/);
  assert.match(status, /\*\*stacked draft pull requests\*\*\s+opened early rather than filing a separate\s+template tracking issue/);
  assert.match(status, /Multiple stacked draft pull requests may be open at\s+once for logical release groups, even before final image versions are known/);
  assert.match(status, /from origin repository, to\s+the `livingproof` image, to\s+\[release-qualification\]\[release-qualification-repo\]/);
  assert.match(status, /flip it from draft\s+to ready for review once exact versions pass\s+\[release-qualification\]\[release-qualification-repo\], with direct links to the\s+live qualification reports and proof/);

  const mergeFromReview = section(board, 'Merge from In Review');
  assert.match(mergeFromReview, /keep the item in \*\*In Review\*\* until it is merged into\s+\[verification-report-template\]\[template-repo\]/);

  const verifying = section(board, 'Verifying after Merge');
  assert.match(verifying, /keep\s+the item in \*\*In Review\*\*/);
  assert.match(verifying, /Once internal work merges to `main`, or once a customer-facing change merges\s+into \[verification-report-template\]\[template-repo\]/);

  const statusCheck = section(board, 'Status check');
  assert.match(statusCheck, /Keep customer-facing features and fixes in \*\*In Review\*\* until they are\s+merged into \[verification-report-template\]\[template-repo\]/);
});
