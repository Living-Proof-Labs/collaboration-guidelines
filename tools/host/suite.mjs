// SPDX-License-Identifier: Apache-2.0
// Node's JUnit reporter emits top-level test cases without this suite; the
// provider's JUnit parser requires them inside a testsuite element.
import { describe } from 'node:test';
import { readdir } from 'node:fs/promises';
describe('Guidelines and host checks', async () => {
  for (const name of [
    'docs-brand-review.test.mjs',
    'docs-brand-workflow.test.mjs',
    'pip-compile-header.test.mjs',
    'retired-settings-references.test.mjs',
  ]) {
    await import(new URL(`../../tests/${name}`, import.meta.url));
  }
  await import('./test.mjs');
});
