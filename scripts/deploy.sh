#!/usr/bin/env bash
source "$(dirname "$0")/common.sh"
stage deploy
: "${ENVIRONMENT:?ENVIRONMENT is required}"
: "${NODE_PORT:=30100}"
: "${APP_PORT:=3000}"
: "${REPLICAS:=1}"
if dry; then
  echo "[dry-run] kubectl apply"
  echo "APP_URL=http://localhost:$NODE_PORT"
  exit 0
fi

[[ -f "$WORK/image.txt" ]] || { echo "ERROR: Image reference not found. Run build first." >&2; exit 1; }
[[ "$NODE_PORT" =~ ^[0-9]+$ ]] && (( NODE_PORT >= 30100 && NODE_PORT <= 30199 )) || { echo "ERROR: NODE_PORT must be between 30100 and 30199." >&2; exit 1; }
[[ "$APP_PORT" =~ ^[0-9]+$ ]] && (( APP_PORT >= 1 && APP_PORT <= 65535 )) || { echo "ERROR: APP_PORT must be between 1 and 65535." >&2; exit 1; }
[[ "$REPLICAS" =~ ^[0-9]+$ ]] && (( REPLICAS >= 1 && REPLICAS <= 5 )) || { echo "ERROR: REPLICAS must be between 1 and 5." >&2; exit 1; }
: "${DOCKER_USER:?DOCKER_USER is required to create the Kubernetes image-pull secret}"
: "${DOCKER_TOKEN:?DOCKER_TOKEN is required to create the Kubernetes image-pull secret}"

if [[ "$TARGET" == "microk8s" ]]; then
  KUBECTL=("$MICROK8S" kubectl)
  HOST="localhost"
else
  [[ -f "$PLATFORM/kubeconfig" ]] || { echo "ERROR: kubeconfig not found. Run configure first." >&2; exit 1; }
  export KUBECONFIG="$PLATFORM/kubeconfig"
  KUBECTL=(kubectl)
  HOST="$(cat "$PLATFORM/ip.txt")"
fi

"${KUBECTL[@]}" create namespace "$ENVIRONMENT" --dry-run=client -o yaml | "${KUBECTL[@]}" apply -f -

# Create/update the image pull secret without putting registry credentials in process arguments or logs.
DOCKER_CONFIG="$(mktemp -d "$PLATFORM/docker-config.XXXXXX")"
export DOCKER_CONFIG
cleanup() {
  docker logout >/dev/null 2>&1 || true
  rm -rf "$DOCKER_CONFIG"
}
trap cleanup EXIT
printf '%s' "$DOCKER_TOKEN" | docker login --username "$DOCKER_USER" --password-stdin >/dev/null
"${KUBECTL[@]}" -n "$ENVIRONMENT" create secret generic dockerhub-registry \
  --type=kubernetes.io/dockerconfigjson \
  --from-file=.dockerconfigjson="$DOCKER_CONFIG/config.json" \
  --dry-run=client -o yaml | "${KUBECTL[@]}" apply -f -
docker logout >/dev/null 2>&1 || true
rm -rf "$DOCKER_CONFIG"
trap - EXIT

export PROJECT_NAME NODE_PORT NAMESPACE="$ENVIRONMENT" IMAGE="$(cat "$WORK/image.txt")" REPLICAS APP_PORT
command -v envsubst >/dev/null || { echo "ERROR: envsubst is required." >&2; exit 1; }
envsubst '${PROJECT_NAME} ${NAMESPACE} ${IMAGE} ${REPLICAS} ${APP_PORT} ${NODE_PORT}' < "$ROOT/k8s/app.yaml.tpl" > "$WORK/app.yaml"
"${KUBECTL[@]}" apply --dry-run=server -f "$WORK/app.yaml"
"${KUBECTL[@]}" apply -f "$WORK/app.yaml"
"${KUBECTL[@]}" -n "$ENVIRONMENT" rollout status "deploy/$PROJECT_NAME" --timeout=300s
echo "APP_URL=http://$HOST:$NODE_PORT"
