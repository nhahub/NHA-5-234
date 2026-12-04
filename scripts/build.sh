#!/usr/bin/env bash
source "$(dirname "$0")/common.sh"
stage build
if dry; then
  echo "[dry-run] docker build + push"
  echo "demo/$PROJECT_NAME:demo" > "$WORK/image.txt"
  exit 0
fi

: "${REPO_URL:?REPO_URL is required}"
: "${DOCKER_USER:?DOCKER_USER is required}"
: "${DOCKER_TOKEN:?DOCKER_TOKEN is required}"
command -v git >/dev/null || { echo "ERROR: git is required." >&2; exit 1; }
command -v docker >/dev/null || { echo "ERROR: docker CLI is required and must reach a Docker daemon." >&2; exit 1; }
[[ "$DOCKER_USER" =~ ^[a-z0-9][a-z0-9_-]{1,29}$ ]] || { echo "ERROR: DOCKER_USER is not a valid Docker Hub username." >&2; exit 1; }

rm -rf "$WORK/src"
git clone --depth 1 -- "$REPO_URL" "$WORK/src"
[[ -f "$WORK/src/Dockerfile" ]] || { echo "ERROR: The repository must contain a Dockerfile at its root." >&2; exit 1; }
TAG="$(git -C "$WORK/src" rev-parse --short HEAD)"
IMAGE="$DOCKER_USER/$PROJECT_NAME:$TAG"

docker build --pull -t "$IMAGE" "$WORK/src"
DOCKER_CONFIG="$(mktemp -d "$PLATFORM/docker-config.XXXXXX")"
export DOCKER_CONFIG
cleanup() {
  docker logout >/dev/null 2>&1 || true
  rm -rf "$DOCKER_CONFIG"
}
trap cleanup EXIT
printf '%s' "$DOCKER_TOKEN" | docker login --username "$DOCKER_USER" --password-stdin >/dev/null
docker push "$IMAGE"
echo "$IMAGE" > "$WORK/image.txt"
echo "Image pushed: $IMAGE"
