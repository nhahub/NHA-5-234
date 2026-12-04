#!/usr/bin/env bash
source "$(dirname "$0")/common.sh"
stage configure
if dry; then echo "[dry-run] configure ($TARGET)"; exit 0; fi

if [[ "$TARGET" == "microk8s" ]]; then
  if [[ ! -x "$MICROK8S" ]]; then
    echo "ERROR: MicroK8s not found at $MICROK8S." >&2
    echo "Install it inside WSL/Ubuntu: sudo snap install microk8s --classic" >&2
    exit 1
  fi
  "$MICROK8S" status --wait-ready
  "$MICROK8S" kubectl get nodes
  exit 0
fi

[[ -f "$PLATFORM/ip.txt" ]] || { echo "ERROR: No provisioned server IP found. Run provision first." >&2; exit 1; }
[[ -f "$PLATFORM/kubeconfig" ]] && { echo "Server already configured - skipping."; exit 0; }
: "${SSH_KEY_PATH:?SSH_KEY_PATH is required for TARGET=aws}"
command -v ssh-keyscan >/dev/null || { echo "ERROR: ssh-keyscan is required." >&2; exit 1; }
command -v ansible-playbook >/dev/null || { echo "ERROR: ansible-playbook is required." >&2; exit 1; }
IP="$(cat "$PLATFORM/ip.txt")"
# Trust-on-first-use: pin the ephemeral EC2 host key for this platform workspace.
ssh-keyscan -H -T 10 "$IP" > "$PLATFORM/known_hosts" 2>/dev/null
[[ -s "$PLATFORM/known_hosts" ]] || { echo "ERROR: Could not retrieve the server SSH host key." >&2; exit 1; }
chmod 600 "$PLATFORM/known_hosts"
ANSIBLE_HOST_KEY_CHECKING=True \
ANSIBLE_SSH_COMMON_ARGS="-o UserKnownHostsFile=$PLATFORM/known_hosts -o StrictHostKeyChecking=yes" \
ansible-playbook -i "$IP," -u ubuntu --private-key "$SSH_KEY_PATH" \
  -e "kubeconfig_dest=$PLATFORM/kubeconfig" "$ROOT/ansible/playbook.yml"
sed -i "s#https://127.0.0.1:6443#https://$IP:6443#" "$PLATFORM/kubeconfig"
chmod 600 "$PLATFORM/kubeconfig"
