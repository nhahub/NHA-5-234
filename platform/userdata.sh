#!/bin/bash
# Runs once, as root, on the first boot of the control server (cloud-init). Takes about 5-8 minutes.
set -euxo pipefail
exec > >(tee -a /var/log/autodeployers-init.log) 2>&1
export DEBIAN_FRONTEND=noninteractive

# 2 GB swap: the frontend build and Docker builds need more than the RAM alone on a small instance
if ! swapon --show | grep -q /swapfile; then
  fallocate -l 2G /swapfile; chmod 600 /swapfile; mkswap /swapfile; swapon /swapfile
  echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

apt-get update
apt-get install -y ca-certificates curl gnupg git unzip jq gettext-base build-essential python3 openssl docker.io ansible

# Node.js 22
curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
apt-get install -y nodejs

# Terraform
. /etc/os-release
curl -fsSL https://apt.releases.hashicorp.com/gpg | gpg --dearmor -o /usr/share/keyrings/hashicorp.gpg
echo "deb [signed-by=/usr/share/keyrings/hashicorp.gpg] https://apt.releases.hashicorp.com $VERSION_CODENAME main" > /etc/apt/sources.list.d/hashicorp.list
apt-get update
apt-get install -y terraform

# kubectl
KVER="$(curl -fsSL https://dl.k8s.io/release/stable.txt)"
curl -fsSLo /usr/local/bin/kubectl "https://dl.k8s.io/release/${KVER}/bin/linux/amd64/kubectl"
chmod +x /usr/local/bin/kubectl

# AWS CLI v2
curl -fsSLo /tmp/awscliv2.zip https://awscli.amazonaws.com/awscli-exe-linux-x86_64.zip
unzip -q /tmp/awscliv2.zip -d /tmp
/tmp/aws/install

# The project
systemctl enable --now docker
rm -rf /opt/autodeployers
git clone --depth 1 __REPO_URL__ /opt/autodeployers
mkdir -p /opt/autodeployers-data
chmod +x /opt/autodeployers/platform/*.sh
chown -R ubuntu:ubuntu /opt/autodeployers /opt/autodeployers-data
usermod -aG docker ubuntu
sudo -u ubuntu bash -c 'cd /opt/autodeployers/backend && npm install --no-audit --no-fund && npm run build:web'

# Service: starts only after setup-secrets.sh has written backend/.env
cat > /etc/systemd/system/autodeployers.service <<'UNIT'
[Unit]
Description=AutoDeployers backend + dashboard
After=network-online.target docker.service
ConditionPathExists=/opt/autodeployers/backend/.env

[Service]
User=ubuntu
SupplementaryGroups=docker
WorkingDirectory=/opt/autodeployers/backend
ExecStart=/usr/bin/node --env-file=.env server.js
Restart=always
RestartSec=3
AmbientCapabilities=CAP_NET_BIND_SERVICE

[Install]
WantedBy=multi-user.target
UNIT
systemctl daemon-reload
systemctl enable autodeployers

touch /var/lib/autodeployers-ready
echo "INIT DONE"
