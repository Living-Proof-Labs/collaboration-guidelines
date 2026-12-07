# SPDX-License-Identifier: Apache-2.0
# This repository's tooling, not the shared host image or an application runtime.
FROM node:24.23.0-bookworm-slim@sha256:f3690d9da7fcdea20facb2f14f08cbd0f6e442164d8b4bae44f11e850597b48f AS tooling
RUN apt-get update && apt-get install -y --no-install-recommends git ca-certificates curl && rm -rf /var/lib/apt/lists/*
COPY tools/tooling/install-task.sh /tmp/install-task.sh
RUN --mount=type=secret,id=ca,required=false \
    if [ -f /run/secrets/ca ]; then export CURL_CA_BUNDLE=/run/secrets/ca; fi; \
    bash /tmp/install-task.sh && rm /tmp/install-task.sh
WORKDIR /work
COPY package*.json ./
RUN --mount=type=secret,id=ca,required=false \
    if [ -f /run/secrets/ca ]; then export NODE_EXTRA_CA_CERTS=/run/secrets/ca; fi; \
    npm ci --ignore-scripts
COPY . .
CMD ["bash", "tools/host/test.sh"]
