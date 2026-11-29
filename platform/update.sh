#!/usr/bin/env bash
# Run ON THE SERVER after you push new code to GitHub.
set -euo pipefail
cd /opt/autodeployers
git pull --ff-only
cd backend && npm install --no-audit --no-fund && npm run build:web
sudo systemctl restart autodeployers
systemctl is-active autodeployers
