// SPDX-License-Identifier: Apache-2.0
import assert from 'node:assert/strict';
import {test, describe} from 'node:test';
import {createHash} from 'node:crypto';
import {resolve, verify, validate} from './lock.mjs';
import {main} from './lock.mjs';
const bytes = Buffer.from('body { color: teal; }\n');
const newBytes = Buffer.from('body { color: aqua; }\n');
const hash = createHash('sha256').update(bytes).digest('hex');
const commits = {'v1.0.0': 'a'.repeat(40), 'v1.1.0': 'b'.repeat(40)};
export function get(url) {
  if (url.includes('/releases/tags/')) return JSON.stringify({tag_name:url.split('/').at(-1),draft:false,prerelease:false});
  if (url.includes('/commits/')) return JSON.stringify({sha:commits[url.split('/').at(-1)]});
  return url.includes('b'.repeat(40)) ? newBytes : bytes;
}
export const previous = {repository:'Living-Proof-Labs/collaboration-guidelines',version:'v1.0.0',commit:commits['v1.0.0'],path:'brand/docs/brand.css',sha256:hash};
describe('Docs brand provenance', () => {
for (const version of ['main','v1','v1.0','v1.1.0-rc.1','v01.0.0','v1.0.0;echo bad']) test(`reject invalid version ${version}`, () => {
  assert.throws(() => validate({...previous,version}));
});
test('reject moved old tag, corrupt checksum and unexpected fields', () => {
  assert.throws(() => verify({...previous,commit:'c'.repeat(40)},get), /provenance/);
  assert.throws(() => verify({...previous,sha256:'0'.repeat(64)},get), /provenance/);
  assert.throws(() => validate({...previous,extra:true}));
});
for (const change of [{draft:true},{prerelease:true},{tag_name:'v9.0.0'}]) test(`reject release metadata ${JSON.stringify(change)}`, () => {
  assert.throws(() => resolve('v1.1.0', url => url.includes('/releases/') ? JSON.stringify({tag_name:'v1.1.0',draft:false,prerelease:false,...change}) : get(url)), /published stable/);
});
test('reject network failure, empty CSS and tag movement during download', () => {
  assert.throws(() => resolve('v1.1.0',()=>{throw Error('HTTP 404');}), /404/);
  assert.throws(() => resolve('v1.1.0',url=>url.includes('raw.githubusercontent')?Buffer.alloc(0):get(url)), /empty/);
  let reads=0;
  assert.throws(() => resolve('v1.1.0',url=>url.includes('/commits/') && ++reads===2 ? JSON.stringify({sha:'c'.repeat(40)}):get(url)), /moved/);
});

test('retired update mode refuses before reading or writing a lock', () => {
  assert.throws(() => main(['--update']), /Usage/);
});
});
