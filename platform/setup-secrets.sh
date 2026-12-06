#!/usr/bin/env bash
# Run ON THE SERVER (after ssh), once. Asks for your secrets, writes backend/.env (chmod 600), starts the service.
# Nothing you type here is stored in Git or in Terraform.
set -euo pipefail
APP=/opt/autodeployers
[ -f /var/lib/autodeployers-ready ] || { echo "The server is still installing. Wait a few minutes (tail -f /var/log/autodeployers-init.log) and run this again."; exit 1; }

ask()  { read -rp  "$1: " "$2"; }
asks() { read -rsp "$1: " "$2"; echo; }
PW_RE='^[A-Za-z0-9._@%+=-]{10,}$'   # letters, digits and . _ @ % + = - only (keeps the .env file safe)

echo "== Dashboard accounts (min 10 chars; letters, digits and . _ @ % + = - only) =="
asks "Admin password (can deploy)" ADMIN_PASSWORD;  [[ $ADMIN_PASSWORD  =~ $PW_RE ]] || { echo "Admin password not accepted."; exit 1; }
asks "Viewer password (read-only)" VIEWER_PASSWORD; [[ $VIEWER_PASSWORD =~ $PW_RE ]] || { echo "Viewer password not accepted."; exit 1; }
echo "== Docker Hub =="
ask  "Docker Hub username" DOCKER_USER
asks "Docker Hub access token" DOCKER_TOKEN
echo "== AI (Gemini) - press Enter to skip =="
asks "Gemini API key" GEMINI_API_KEY
echo "== AWS access keys of the autodeployers-cli user =="
ask  "AWS Access key ID" AWS_KEY
asks "AWS Secret access key" AWS_SECRET

aws configure set aws_access_key_id "$AWS_KEY"
aws configure set aws_secret_access_key "$AWS_SECRET"
aws configure set region eu-north-1
aws configure set output json
aws sts get-caller-identity >/dev/null || { echo "AWS rejected those keys."; exit 1; }

# The server's own key for the app server it will create (never leaves this machine)
[ -f ~/.ssh/autodeployers ] || ssh-keygen -t ed25519 -N "" -q -f ~/.ssh/autodeployers

sudo systemctl stop autodeployers 2>/dev/null || true
rm -f "$APP"/backend/autodeployers.db*
umask 077
cat > "$APP/backend/.env" <<ENV
PORT=80
PUBLIC=1
DRY_RUN=0
DATA_DIR=/opt/autodeployers/workspace
TF_AUTO_APPROVE=1
ORCHESTRATOR=local
TARGET=aws
SSH_KEY_PATH=/home/ubuntu/.ssh/autodeployers
INSTANCE_TYPE=t3.small
DOCKER_USER=$DOCKER_USER
DOCKER_TOKEN=$DOCKER_TOKEN
ADMIN_USER=admin
ADMIN_PASSWORD=$ADMIN_PASSWORD
VIEWER_USER=viewer
VIEWER_PASSWORD=$VIEWER_PASSWORD
AUTH_SECRET=$(openssl rand -hex 32)
GEMINI_API_KEY=$GEMINI_API_KEY
AWS_REGION=eu-north-1
AWS_DEFAULT_REGION=eu-north-1
ENV
sudo systemctl restart autodeployers
sleep 3
systemctl is-active autodeployers && echo "Running. Open the dashboard link and sign in as admin."
