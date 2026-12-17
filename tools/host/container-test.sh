#!/usr/bin/env bash
# SPDX-License-Identifier: Apache-2.0
set -euo pipefail
source environments/host/trust.sh
image='ghcr.io/living-proof-labs/browser-development:1.0.0@sha256:aa708cf799bdf204b32305d888f8880992f13428ea51bdca03fa06126070ccb4'
mkdir -p artifacts
rm -f artifacts/guidelines.xml
extra=()
if [[ -n ${HOST_BUILD_CA_FILE:-} ]]; then
  extra+=(--mount "type=bind,src=$HOST_BUILD_CA_FILE,dst=/tmp/provider-ca.pem,readonly" -e NODE_EXTRA_CA_CERTS=/tmp/provider-ca.pem)
fi
cid=$(docker create --mount "type=bind,src=$PWD,dst=/src,readonly" "${extra[@]}" "$image" \
  bash -euo pipefail -c 'mkdir -p /work && cp -a /src/. /work && cd /work && npm ci --ignore-scripts && bash tools/host/test.sh')
trap 'docker rm -f "$cid" >/dev/null' EXIT
status=0
docker start -a "$cid" || status=$?
docker cp "$cid:/work/artifacts/." artifacts/ || status=1
exit "$status"
