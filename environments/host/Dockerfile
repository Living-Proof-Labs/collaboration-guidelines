# SPDX-License-Identifier: Apache-2.0
# Reusable host image; project language runtimes belong in repository images.
ARG HOST_BASE=ubuntu:24.04@sha256:541f4bc68ba6724c7bbf055e3f8e9fd1be134f690a5521a22e7904249ed82f09
FROM ${HOST_BASE}
COPY environments/host/ /opt/living-proof-host/
RUN --mount=type=secret,id=ca,required=false \
    if [ -f /run/secrets/ca ]; then export CURL_CA_BUNDLE=/run/secrets/ca; fi; \
    bash /opt/living-proof-host/install.sh
WORKDIR /workspace
CMD ["bash"]
