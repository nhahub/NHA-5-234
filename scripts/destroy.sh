#!/usr/bin/env bash
PROJECT_NAME=_destroy
source "$(dirname "$0")/common.sh"
if [[ "$TARGET" == "microk8s" ]]; then
  echo "TARGET=microk8s: no AWS resources to destroy."
  echo "To remove an application, run: microk8s kubectl delete deployment,service --all -n <environment>"
  exit 0
fi
if [[ -f "$PLATFORM/terraform.tfstate" ]]; then
  [[ -f "$PLATFORM/terraform.tfvars" ]] || { echo "ERROR: Terraform variables file is missing; refusing to destroy without the original network settings." >&2; exit 1; }
  TF=(terraform "-chdir=$ROOT/terraform")
  "${TF[@]}" destroy -auto-approve -input=false -state="$PLATFORM/terraform.tfstate" \
    -var-file="$PLATFORM/terraform.tfvars" \
    -var "project_name=autodeployers-platform" -var "environment=shared" \
    -var "public_key_path=$PLATFORM/key.pub" -var "instance_type=${INSTANCE_TYPE:-t3.micro}" -var "region=${AWS_DEFAULT_REGION:-us-east-1}"
fi
rm -rf "$PLATFORM"
find "$BASE" -mindepth 1 -maxdepth 1 -type d -exec rm -rf -- {} +
echo "AWS app server destroyed. Pipeline workspace files were cleaned; SQLite deployment history remains separate."
