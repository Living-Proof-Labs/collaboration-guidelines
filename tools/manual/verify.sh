#!/usr/bin/env bash
# SPDX-License-Identifier: Apache-2.0
set -euo pipefail
mkdir -p artifacts
if [[ -e artifacts/manual ]]; then
  archive=$(mktemp -d artifacts/manual-previous.XXXXXX)
  mv artifacts/manual "$archive/"
fi
mkdir -p artifacts/manual
if [[ -n ${MANUAL_BRAND_STAGED:-} && -z ${MANUAL_BRAND_PATH:-} ]]; then
  export MANUAL_BRAND_PATH=$MANUAL_BRAND_STAGED
fi
# Capture verified build evidence from the staged bytes, without networking.
if [[ -z ${MANUAL_BRAND_SHA256:-} ]]; then
  MANUAL_BRAND_SHA256=$(python tools/manual/brand.py --digest)
fi
export MANUAL_BRAND_SHA256
python tools/manual/build.py
python -m pytest tests/manual -q --junitxml=artifacts/manual/tests.xml
