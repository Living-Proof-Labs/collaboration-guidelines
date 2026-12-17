#!/usr/bin/env bash
# SPDX-License-Identifier: Apache-2.0
set -euo pipefail
source environments/host/trust.sh
# Cross-repository consumer proof only; never edit or publish consumer sources.
repo=https://github.com/Living-Proof-Labs/livingproof-common.git
ref=v1.2.16
expected=415bd081e6528aa29f92889fb41aa34ecdae9676
mkdir -p artifacts
rm -f artifacts/consumer.xml artifacts/consumer-source.txt
output=$(cd artifacts && pwd)
work=$(mktemp -d)
cid=
cleanup() {
  [[ -z $cid ]] || docker rm -f "$cid" >/dev/null
  rm -rf -- "$work"
}
trap cleanup EXIT
git clone --quiet --depth 1 --branch "$ref" "$repo" "$work/common"
test "$(git -C "$work/common" rev-parse HEAD)" = "$expected"
printf '%s %s %s\n' "$repo" "$ref" "$expected" > "$output/consumer-source.txt"
# Same documented development target; copy the isolated checkout so this works
# with an authorized remote/socket daemon without host-path mount assumptions.
args=(--label "org.opencontainers.image.revision=$expected")
if [[ -n ${HOST_BUILD_CA_FILE:-} ]]; then
  args+=(--secret "id=ca,src=$HOST_BUILD_CA_FILE")
fi
docker build "${args[@]}" --target development -t living-proof-consumer-validation:local "$work/common"
runtime_args=()
if [[ -n ${HOST_BUILD_CA_FILE:-} ]]; then
  runtime_args+=(--mount "type=bind,src=$HOST_BUILD_CA_FILE,dst=/run/provider-ca.pem,readonly" --env SSL_CERT_FILE=/run/provider-ca.pem)
fi
cid=$(docker create "${runtime_args[@]}" --user 0:0 living-proof-consumer-validation:local bash -ec 'git config --global --add safe.directory /workspace/common && task -t Taskfile.runtime.yml setup && task -t Taskfile.runtime.yml test')
docker cp "$work/common/." "$cid:/workspace/common/"
status=0
docker start -a "$cid" || status=$?
docker cp "$cid:/workspace/common/artifacts/tests.xml" "$output/consumer.xml" || status=1
exit "$status"
