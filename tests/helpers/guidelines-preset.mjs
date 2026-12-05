// SPDX-License-Identifier: Apache-2.0
import assert from 'node:assert/strict';

export const GUIDELINES_REPO = 'Living-Proof-Labs/collaboration-guidelines';
export const RELEASE_TAG = /^v(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)$/;
const OWNER = `github>${GUIDELINES_REPO}:`;
// Renovate also accepts subdirectory, default, and platform-local references.
const SAME_REPO = /^(?:github>|local>)?Living-Proof-Labs\/collaboration-guidelines(?=[:#]|\/\/|$)/i;
const PIN = /^(?:renovate-preset|renovate-batching\/(roots|consumers|image|leaves))#(.+)$/;

export function guidelinesPreset(config) {
  const refs = (config.extends ?? []).filter(ref => SAME_REPO.test(ref));
  assert.equal(refs.length, 1, `expected one guidelines preset pin, got ${JSON.stringify(refs)}`);
  const match = PIN.exec(refs[0].slice(OWNER.length));
  assert.ok(refs[0].startsWith(OWNER) && match && OWNER + match[0] === refs[0]
    && RELEASE_TAG.test(match[2]), `${refs[0]} must name a supported preset at a full vX.Y.Z release tag`);
  return { lane: match[1] ?? null, tag: match[2] };
}
