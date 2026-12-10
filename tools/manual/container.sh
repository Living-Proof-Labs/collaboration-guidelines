#!/usr/bin/env bash
# SPDX-License-Identifier: Apache-2.0
set -euo pipefail
case ${1:-} in
  build)
    args=()
    if [[ -n ${HOST_BUILD_CA_FILE:-} ]]; then args+=(--secret "id=ca,src=$HOST_BUILD_CA_FILE"); fi
    source_commit=$(git rev-parse HEAD)
    source_dirty=false
    if [[ -n $(git status --porcelain) ]]; then source_dirty=true; fi
    prepare_brand=true
    if [[ -n ${MANUAL_BRAND_STAGED:-} ]]; then prepare_brand=false; fi
    docker build "${args[@]}" --build-arg PREPARE_MANUAL_BRAND="$prepare_brand" \
      --build-arg SOURCE_COMMIT="$source_commit" \
      --build-arg SOURCE_DIRTY="$source_dirty" \
      -f tools/manual/Dockerfile -t collaboration-manual:local .
    ;;
  verify)
    mkdir -p artifacts
    if [[ -e artifacts/manual ]]; then
      archive=$(mktemp -d artifacts/manual-previous.XXXXXX)
      mv artifacts/manual "$archive/"
    fi
    mkdir -p artifacts/manual
    # Rebuild the source snapshot (cached dependency layers) before verifying.
    # Identity is embedded in that image, never supplied from a later checkout.
    bash tools/manual/container.sh build
    # Local CSS is staged by Docker build. On GitHub the pinned action supplies it.
    brand_args=()
    if [[ -n ${MANUAL_BRAND_STAGED:-} ]]; then
      brand=$MANUAL_BRAND_STAGED
      [[ $brand = /* ]] || brand=$PWD/$brand
      test -s "$brand"
      brand_args=(--mount "type=bind,src=$brand,dst=/tmp/manual-brand.css,readonly"
                  -e MANUAL_BRAND_PATH=/tmp/manual-brand.css)
    fi
    cid=$(docker create --network none "${brand_args[@]}" \
      -e GITHUB_RUN_ID="${GITHUB_RUN_ID:-}" \
      -e GITHUB_RUN_ATTEMPT="${GITHUB_RUN_ATTEMPT:-}" -e MANUAL_VERSION="${MANUAL_VERSION:-}" \
      collaboration-manual:local)
    trap 'docker rm -f "$cid" >/dev/null' EXIT
    status=0
    docker start -a "$cid" || status=$?
    docker cp "$cid:/work/artifacts/manual/." artifacts/manual/ || status=1
    exit "$status"
    ;;
  *) echo 'Usage: container.sh build|verify' >&2; exit 2 ;;
esac
