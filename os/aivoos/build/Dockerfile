# AivoOS AOSP build container — the pinned, reproducible environment that
# build.sh runs inside (README "## Build"; .github/workflows/aivoos-ci.yml
# aosp-build job; os/aivoos/ci/aivoos-image.yml template).
#
# This container BUILDS the image only. It needs no KVM; booting the result
# (Cuttlefish) is scripts/aivoos/launch-cuttlefish.sh on a KVM-capable host.
#
# The AOSP tag is pinned HERE and in build.sh (single default, overridable as
# a build arg for deliberate bumps — bump in a PR that also re-runs the smoke
# test, never silently). android-15.0.0_r1 is the tag aivo_pad_cf.mk's
# Cuttlefish inherit path was written against.
#
# AOSP builds with its own prebuilt clang/JDK toolchains out of the source
# tree; the packages below are the documented host dependencies
# (https://source.android.com/docs/setup/start/requirements) plus repo's
# python3/git needs. Ubuntu 22.04 is the AOSP-supported host baseline.

FROM ubuntu:22.04@sha256:076e7bf82319619f28dd0aa9c02ab34b055ad37100395b4f49a2ffba04fb5e11

ARG AOSP_TAG=android-15.0.0_r1
ENV AOSP_TAG=${AOSP_TAG} \
    DEBIAN_FRONTEND=noninteractive \
    # repo launcher refuses to run without a git identity; builds are
    # non-interactive so give it a machine identity (not a person).
    GIT_AUTHOR_NAME="aivoos-build" \
    GIT_AUTHOR_EMAIL="aivoos-build@invalid.local" \
    GIT_COMMITTER_NAME="aivoos-build" \
    GIT_COMMITTER_EMAIL="aivoos-build@invalid.local"

# Host packages: AOSP build prerequisites (bc/bison/flex/libssl for kernels,
# zip/unzip/rsync for packaging, xxd for avb tooling) + curl/ca-certificates
# for the repo launcher download. Versions ride the pinned ubuntu:22.04 base
# (repo hadolint policy: base tags are the pin — .hadolint.yaml DL3008).
RUN apt-get update && apt-get install -y --no-install-recommends \
        bc \
        bison \
        build-essential \
        ca-certificates \
        ccache \
        cpio \
        curl \
        flex \
        fontconfig \
        git \
        git-lfs \
        gnupg \
        jq \
        libelf-dev \
        libncurses5-dev \
        libssl-dev \
        libxml2-utils \
        openjdk-17-jdk-headless \
        openssl \
        python3 \
        python3-venv \
        rsync \
        ssh \
        unzip \
        wget \
        xxd \
        zip \
        zlib1g-dev \
    && rm -rf /var/lib/apt/lists/*

# The repo launcher (Google's multi-repo tool), fetched from the git-repo
# project at a PINNED TAG (immutable content, unlike the floating
# storage.googleapis.com/git-repo-downloads/repo object) and verified by
# SHA-256 so the container build fails closed on any tamper or silent
# change. Hash computed from the v2.65 tag content; bump tag + hash together,
# deliberately. gitiles serves file blobs base64-encoded (?format=TEXT).
RUN curl -sSfL "https://gerrit.googlesource.com/git-repo/+/refs/tags/v2.65/repo?format=TEXT" \
        | base64 -d > /usr/local/bin/repo \
    && echo "1211b57b57e4122a9c546295a59b37d24068f1164d0e87bef096d5323c413e4f  /usr/local/bin/repo" \
        | sha256sum -c - \
    && chmod 0755 /usr/local/bin/repo

# git config for the root build user (repo sync calls git directly).
RUN git config --system user.name "aivoos-build" \
    && git config --system user.email "aivoos-build@invalid.local" \
    && git config --system color.ui false

# The kit (os/aivoos) is bind-mounted at /kit and the AOSP work tree at
# /aosp by the caller — nothing is baked into the image, so the same
# container serves every tag/target. build.sh is COPY'd as a convenience
# fallback; the canonical invocation runs the mounted /kit/build/build.sh so
# the script version always matches the mounted device tree.
COPY build.sh /usr/local/bin/aivoos-build.sh
RUN chmod 0755 /usr/local/bin/aivoos-build.sh

WORKDIR /aosp

# No default target: running the container without an explicit build.sh
# invocation prints the operator checklist instead of doing fake work.
ENTRYPOINT ["/bin/bash"]
CMD ["/usr/local/bin/aivoos-build.sh", "--help"]
