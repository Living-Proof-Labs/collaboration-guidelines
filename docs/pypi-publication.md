<!-- SPDX-License-Identifier: Apache-2.0 -->

# Publish verified Python distributions

This is the shared component for [the PyPI migration](https://github.com/Living-Proof-Labs/collaboration-guidelines/issues/27).
It extends the existing tested-artifact release approach; it does not build,
resolve versions, download releases, or replace consumer provenance checks.

## Keep the publisher in the package repository

[PyPI does not support registering reusable workflows as Trusted Publishers](https://docs.pypi.org/trusted-publishers/troubleshooting/#reusable-workflows-on-github).
Use the composite action in a job defined directly in the package repository.
Name the caller workflow `publish-pypi.yml`, matching the pending publisher tuples.
Register that repository's owner, repository name, `publish-pypi.yml` and `pypi`
environment with PyPI. Do not register this shared repository as the publisher.
The environment must restrict deployment to protected main. Its name must match
PyPI registration exactly. Owners configure these settings separately; adopting
this action does not create them or establish that they exist.

## Prepare once with read-only permissions

Reuse the package's existing release verification job. Before handing off bytes:

- Bind the package/version to its exact verified source commit and successful
  protected release/build. For an existing release, check immutable, published,
  non-prerelease status, exact tag commit, authentic asset digests and checksum
  manifest, and embedded build provenance where the package provides it.
- Run the package's clean installed tests and `twine check --strict` on the exact
  wheel(s) and source archive. Never rebuild between validation and publication.
- Upload only those distributions with the existing pinned artifact action.
  Expose the artifact name and a `checksums` job output in standard SHA256SUMS
  format: lowercase SHA-256, two spaces, basename, one entry per line.
- Derive that output from the authenticated, tested bytes in this read-only job,
  not a checksum file supplied by an untrusted artifact. Do not accept arbitrary
  run IDs, fork artifacts, or unverified releases as publication inputs.

The only supported directory is `pypi-dist/` directly under `GITHUB_WORKSPACE`.
The workspace must be a real absolute directory, with no symlink resolution;
the distribution directory and files must not be symlinks. The verifier and
PyPA publisher use this same location. No step or background process may write
these files between verification and upload; the composite places the publisher
immediately after verification. Callers must not start background writers.

The action requires the complete set of wheel(s) and exactly one `.tar.gz` source
archive. It refuses missing, extra, duplicate, changed or symlinked files before
invoking the publisher. It reuses the shared release publisher's SHA-256 helper.
Package-specific compatibility and provenance validation remain in preparation.

## Add a thin publication job

The following job assumes the existing `verify-release` job exports `artifact`
and `checksums` only after all checks pass. The workflow itself uses only a
protected-main push or manual dispatch; PR checks live in a separate workflow.
Replace `REVIEWED_GUIDELINES_COMMIT` with the immutable reviewed release commit
containing this component after it is released. Do not use this placeholder as a
production dependency.

```yaml
publish-pypi:
  needs: verify-release
  if: >-
    github.ref == 'refs/heads/main' && github.ref_protected &&
    needs.verify-release.result == 'success'
  runs-on: ubuntu-24.04
  environment: pypi
  permissions:
    id-token: write
  steps:
    # actions/download-artifact v4.3.0
    - uses: actions/download-artifact@d3f86a106a0bac45b974a628896c90dbdf5c8093
      with:
        name: ${{ needs.verify-release.outputs.artifact }}
        path: pypi-dist/
    - uses: Living-Proof-Labs/collaboration-guidelines/.github/actions/publish-pypi@REVIEWED_GUIDELINES_COMMIT
      with:
        checksums: ${{ needs.verify-release.outputs.checksums }}
```

Keep `contents: read` on preparation and `id-token: write` only on publication.
Do not check out or execute package code in the OIDC job. The transfer is from
the same workflow run; no cross-run artifact lookup or credentials are inputs.
The composite checks the event, main ref and protected-ref context again.
It supports Linux runners, as required by the pinned PyPA publishing action.
There is no password, alternate registry, skip-existing or overwrite option.
If publication is interrupted, inspect public PyPI before authorizing a retry.

## Review and adoption

Before enabling a consumer, independently review its preparation and job gates,
confirm the exact pending/existing PyPI publisher tuple and environment policy,
and verify the action release pin. A local checksum test does not prove OIDC
registration. No public test upload is required or authorized by this component.
After authorized publication, independently download wheel and source from PyPI,
compare both hashes with the tested inputs, and clean-install the public package.
Consumer adoption and future automatic release triggers are separate changes.
