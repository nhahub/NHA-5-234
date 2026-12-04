#!/usr/bin/env bash
set -euo pipefail
umask 077
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
: "${PROJECT_NAME:?PROJECT_NAME is required}"
TARGET="${TARGET:-microk8s}"
case "$TARGET" in
  microk8s|aws) ;;
  *) echo "ERROR: TARGET must be microk8s or aws (got '$TARGET')" >&2; exit 1 ;;
esac
if [[ "$PROJECT_NAME" != "_destroy" && ! "$PROJECT_NAME" =~ ^[a-z0-9]([a-z0-9-]{1,28}[a-z0-9])$ ]]; then
  echo "ERROR: PROJECT_NAME must be a Kubernetes-safe name (3-30 lowercase letters, numbers or hyphens)." >&2
  exit 1
fi
if [[ -n "${ENVIRONMENT:-}" && ! "${ENVIRONMENT}" =~ ^(dev|staging|prod)$ ]]; then
  echo "ERROR: ENVIRONMENT must be dev, staging or prod." >&2
  exit 1
fi
BASE="${DATA_DIR:-$ROOT/workspace}"
PLATFORM="$BASE/_platform"
WORK="$BASE/$PROJECT_NAME"
mkdir -p "$PLATFORM" "$WORK"
stage() { printf '### STAGE: %s\n' "$1"; }
dry() { [[ "${DRY_RUN:-0}" == "1" ]]; }
MICROK8S="${MICROK8S_BIN:-/snap/bin/microk8s}"
