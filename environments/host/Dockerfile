# SPDX-License-Identifier: Apache-2.0
# Reusable host image; project language runtimes belong in repository images.
ARG HOST_BASE=ubuntu:24.04@sha256:168a88cc61bdd95c8f871e3903d4e0a525e340c2b28a70dadd6d1503ecc7c391
FROM ${HOST_BASE}
COPY environments/host/ /opt/living-proof-host/
RUN --mount=type=secret,id=ca,required=false \
    if [ -f /run/secrets/ca ]; then export CURL_CA_BUNDLE=/run/secrets/ca; fi; \
    bash /opt/living-proof-host/install.sh
WORKDIR /workspace
CMD ["bash"]
