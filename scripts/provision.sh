#!/usr/bin/env bash
source "$(dirname "$0")/common.sh"
stage provision
if dry; then echo "[dry-run] provision ($TARGET)"; exit 0; fi

if [[ "$TARGET" == "microk8s" ]]; then
  if [[ ! -x "$MICROK8S" ]]; then
    echo "ERROR: MicroK8s not found at $MICROK8S." >&2
    echo "Install it inside WSL/Ubuntu: sudo snap install microk8s --classic" >&2
    echo 'Then add your user to the microk8s group and open a new terminal.' >&2
    exit 1
  fi
  "$MICROK8S" status --wait-ready
  "$MICROK8S" kubectl get nodes
  echo "127.0.0.1" > "$PLATFORM/ip.txt"
  exit 0
fi

: "${SSH_KEY_PATH:?SSH_KEY_PATH is required for TARGET=aws}"
: "${ADMIN_CIDR:?Set ADMIN_CIDR to your trusted public IP in CIDR format, e.g. 203.0.113.10/32}"
[[ -r "$SSH_KEY_PATH" ]] || { echo "ERROR: SSH_KEY_PATH is not readable." >&2; exit 1; }
[[ "$ADMIN_CIDR" =~ ^([0-9]{1,3}\.){3}[0-9]{1,3}/([0-9]|[12][0-9]|3[0-2])$ ]] || { echo "ERROR: ADMIN_CIDR must be an IPv4 CIDR, e.g. 203.0.113.10/32." >&2; exit 1; }
APP_INGRESS_CIDR="${APP_INGRESS_CIDR:-0.0.0.0/0}"
[[ "$APP_INGRESS_CIDR" =~ ^([0-9]{1,3}\.){3}[0-9]{1,3}/([0-9]|[12][0-9]|3[0-2])$ ]] || { echo "ERROR: APP_INGRESS_CIDR must be an IPv4 CIDR." >&2; exit 1; }

if [[ -f "$PLATFORM/ip.txt" && -f "$PLATFORM/terraform.tfstate" ]]; then
  echo "Server already exists ($(cat "$PLATFORM/ip.txt")) - reusing it."
  exit 0
fi

command -v terraform >/dev/null || { echo "ERROR: terraform is required." >&2; exit 1; }
command -v ssh-keygen >/dev/null || { echo "ERROR: ssh-keygen is required." >&2; exit 1; }
ssh-keygen -y -f "$SSH_KEY_PATH" > "$PLATFORM/key.pub"
cat > "$PLATFORM/terraform.tfvars" <<VARS
allowed_cidr = "$ADMIN_CIDR"
app_ingress_cidr = "$APP_INGRESS_CIDR"
VARS
chmod 600 "$PLATFORM/terraform.tfvars" "$PLATFORM/key.pub"
TF=(terraform "-chdir=$ROOT/terraform")
"${TF[@]}" init -input=false
"${TF[@]}" apply -auto-approve -input=false -state="$PLATFORM/terraform.tfstate" \
  -var-file="$PLATFORM/terraform.tfvars" \
  -var "project_name=autodeployers-platform" -var "environment=shared" \
  -var "public_key_path=$PLATFORM/key.pub" -var "instance_type=${INSTANCE_TYPE:-t3.micro}" -var "region=${AWS_DEFAULT_REGION:-us-east-1}"
"${TF[@]}" output -state="$PLATFORM/terraform.tfstate" -raw public_ip > "$PLATFORM/ip.txt"
echo "Server IP: $(cat "$PLATFORM/ip.txt")"
