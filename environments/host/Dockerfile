# SPDX-License-Identifier: Apache-2.0
# Reusable host image; project language runtimes belong in repository images.
ARG HOST_BASE=ubuntu:24.04@sha256:562111b88caa79c71391c0c4d3c2114a7d5c35915c20561fd893cb1e07929e6b
FROM ${HOST_BASE}
COPY environments/host/ /opt/living-proof-host/
RUN --mount=type=secret,id=ca,required=false \
    if [ -f /run/secrets/ca ]; then export CURL_CA_BUNDLE=/run/secrets/ca; fi; \
    bash /opt/living-proof-host/install.sh
WORKDIR /workspace
CMD ["bash"]
