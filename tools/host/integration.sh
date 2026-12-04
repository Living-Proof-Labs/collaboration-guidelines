#!/usr/bin/env bash
# SPDX-License-Identifier: Apache-2.0
set -euo pipefail
mkdir -p artifacts
socket=${DOCKER_HOST:-unix:///var/run/docker.sock}
[[ $socket == unix://* ]] || { echo 'Integration requires an already-authorized local Unix Docker socket.' >&2; exit 2; }
socket=${socket#unix://}
[[ -S $socket ]] || { echo 'Existing Docker socket unavailable.' >&2; exit 2; }
failed=0
started=$SECONDS
report=artifacts/host.xml
printf '<testsuites><testsuite name="shared-host">\n' > "$report"
run_case() {
  local name=$1
  shift
  printf '<testcase classname="shared-host" name="%s">' "$name" >> "$report"
  if "$@" > "artifacts/host-$name.log" 2>&1; then
    echo "PASS $name"
  else
    echo "FAIL $name (see retained log)"
    printf '<failure message="Command failed; see retained host log"/>' >> "$report"
    failed=$((failed + 1))
  fi
  printf '</testcase>\n' >> "$report"
}
run_case tools-without-project-runtimes docker run --rm living-proof-host:local bash -ec '
  bash /opt/living-proof-host/check.sh tools
  ! command -v python3
  ! command -v uv
  ! command -v node
  dpkg-query -W
'
run_case repeat-install-preserves-config docker run --rm living-proof-host:local bash -ec '
  mkdir -p /root/.config/gh /root/.config/glab-cli /root/.docker
  printf "# preserve-me\n" | tee /root/.config/gh/hosts.yml /root/.config/glab-cli/config.yml >/dev/null
  printf "{\"auths\":{}}\n" > /root/.docker/config.json
  before=$(sha256sum /root/.config/gh/hosts.yml /root/.config/glab-cli/config.yml /root/.docker/config.json)
  bash /opt/living-proof-host/install.sh
  after=$(sha256sum /root/.config/gh/hosts.yml /root/.config/glab-cli/config.yml /root/.docker/config.json)
  test "$before" = "$after"
'
run_case setup-restores-task-path docker run --rm living-proof-host:local bash -ec '
  # Reproduce a saved setup with /usr/local/bin absent from PATH.
  PATH=/usr/bin:/bin bash /opt/living-proof-host/install.sh
  test -x /usr/local/bin/task
  /usr/local/bin/task --version
  command -v glab
'
# Fresh Ubuntu 24.04 with archive.ubuntu.com unreachable must still install, then
# restore the image's own sources. debian13 uses the same runner but a different
# base; this check is the Ubuntu outage path in #175.
if [[ ${HOST_DISTRO:-ubuntu24.04} == ubuntu24.04 ]]; then
  base=$(awk -F= '/^ARG HOST_BASE=ubuntu:24.04@/ {print $2}' environments/host/Dockerfile)
  run_case apt-fallback-when-archive-blocked docker run --rm \
    --add-host archive.ubuntu.com:127.0.0.1 \
    --add-host security.ubuntu.com:127.0.0.1 \
    -v "$PWD/environments/host/apt-install.sh:/apt-install.sh:ro" \
    "$base" \
    bash -ec '
      sh /apt-install.sh --no-install-recommends python3 2>/tmp/apt-install.err
      python3 -c "import sys; print(sys.version)"
      grep -F "using mirror http" /tmp/apt-install.err
      grep -F "URIs: http://archive.ubuntu.com/ubuntu/" /etc/apt/sources.list.d/ubuntu.sources
      ! grep -F azure /etc/apt/sources.list.d/ubuntu.sources
    '
fi
# Explicitly reuses the existing authorized daemon. It is NOT a new nested daemon.
run_case daemon-and-container docker run --rm --mount "type=bind,src=$socket,dst=/var/run/docker.sock" living-proof-host:local bash /opt/living-proof-host/check.sh smoke
run_case compose-and-buildx docker run --rm --mount "type=bind,src=$socket,dst=/var/run/docker.sock" living-proof-host:local bash -ec '
  work=$(mktemp -d)
  cd "$work"
  image="living-proof-host-probe:$(date +%s)-$$"
  trap '\''docker image rm "$image" >/dev/null 2>&1 || true; rm -rf "$work"'\'' EXIT
  printf "FROM ubuntu:24.04@sha256:68ee22004a9109b44973313b02ff7b1de250f1de0f5ecb628d73f579aaff33ac\nRUN test -x /bin/sh\nCMD [\"sh\", \"-ec\", \"test -f /etc/os-release\"]\n" > Dockerfile
  docker buildx build --load -t "$image" .
  printf "services:\n  probe:\n    image: %s\n    network_mode: none\n" "$image" > compose.yml
  docker compose -p "host-probe-$$" run --rm probe
'
printf '</testsuite></testsuites>\n' >> "$report"
sed -i "s/name=\"shared-host\"/name=\"shared-host\" time=\"$((SECONDS - started))\"/" "$report"
exit "$failed"
