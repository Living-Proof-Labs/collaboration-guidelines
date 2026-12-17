#!/usr/bin/env bash
# SPDX-License-Identifier: Apache-2.0
set -euo pipefail
mkdir -p artifacts
{
  printf 'guidelines_commit='; git rev-parse HEAD
  if [[ -z $(git status --porcelain) ]]; then echo 'source_worktree=clean'; else echo 'source_worktree=modified'; fi
  printf 'recorded_at='; date -u +%FT%TZ
  if [[ ${GITHUB_ACTIONS:-false} == true ]]; then
    printf 'execution=GitHub Actions\nrun=%s/%s/actions/runs/%s\n' "$GITHUB_SERVER_URL" "$GITHUB_REPOSITORY" "$GITHUB_RUN_ID"
  else
    printf 'execution=existing authorized local Docker daemon; provider freshness unverified\n'
  fi
  docker info --format 'server={{.ServerVersion}} os={{.OSType}} architecture={{.Architecture}}' || echo 'Docker server unavailable'
  for image in living-proof-host:local ghcr.io/living-proof-labs/browser-development:1.0.0@sha256:aa708cf799bdf204b32305d888f8880992f13428ea51bdca03fa06126070ccb4 living-proof-consumer-validation:local; do
    printf 'image=%s\n' "$image"
    docker image inspect "$image" --format 'id={{.Id}} platform={{.Os}}/{{.Architecture}} digests={{json .RepoDigests}} source={{index .Config.Labels "org.opencontainers.image.revision"}} state={{index .Config.Labels "org.livingproof.source-state"}}' || echo 'Image unavailable'
  done
} > artifacts/execution.txt 2>&1
