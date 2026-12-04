# Test Plan – AutoDeployers

## Automated checks

| ID | Area | Test | Expected result |
|---|---|---|---|
| AUTH-01 | Authentication | Hash and verify a correct password | Verification succeeds |
| AUTH-02 | Authentication | Verify a wrong password | Verification fails |
| AUTH-03 | Authentication | Verify malformed stored hash | Rejected without crashing |
| AUTH-04 | Tokens | Verify a signed token | Payload is returned |
| AUTH-05 | Tokens | Tamper with token | Token is rejected |
| VAL-01 | Validation | Submit valid GitHub repository deployment data | Accepted |
| VAL-02 | Validation | Submit unsupported repository host or HTTP URL | Rejected |
| VAL-03 | Validation | Submit invalid name/environment/replicas/port | Rejected |
| BUILD-01 | Frontend | Run Vite production build | Build completes |
| API-01 | Backend | Run JavaScript syntax checks | No syntax errors |
| PIPE-01 | Shell | Run `bash -n` for all pipeline scripts | No syntax errors |
| TF-01 | Terraform | Run format, init and validate for both modules | Valid configuration |
| ANS-01 | Ansible | Run playbook syntax check | Valid playbook syntax |
| PIPE-02 | Pipeline | Run all four stages with `DRY_RUN=1` | Provision, configure, build and deploy stages complete without cloud resources |
| DOC-01 | Docker | Build the platform Docker image | Multi-stage image builds successfully |

## Manual end-to-end test cases

| ID | Scenario | Steps | Expected result |
|---|---|---|---|
| E2E-01 | Demo mode | Start API with `DRY_RUN=1`, start frontend, sign in as admin and submit a valid deployment | All four stages complete and a simulated app URL appears |
| E2E-02 | Viewer permissions | Sign in as viewer | History and logs are visible; deployment creation is unavailable and API returns 403 if called directly |
| E2E-03 | Invalid deployment | Submit an invalid repository URL, project name or port | API rejects the request with a clear validation message |
| E2E-04 | Registry push | Use a test Docker Hub token and a sample repository with a Dockerfile | Image builds and pushes with a commit-based tag; token is not printed in logs |
| E2E-05 | AWS provisioning | Use a restricted `ADMIN_CIDR` and least-privilege AWS identity | Terraform creates one worker instance and only the intended ingress rules |
| E2E-06 | Server configuration | Run Ansible against the worker | K3s becomes Ready and a private kubeconfig is retrieved |
| E2E-07 | Kubernetes deploy | Deploy the sample app | Namespace, image pull secret, Deployment and NodePort Service are applied; rollout succeeds |
| E2E-08 | Application health | Open the returned app URL and `/healthz` | Sample app responds with HTTP 200 |
| E2E-09 | Failure handling | Use an invalid image or port | Deployment is marked failed and logs show the failing stage without leaking secrets |
| E2E-10 | Cleanup | Run `scripts/destroy.sh` with the same workspace and AWS settings | Worker resources are destroyed and local deployment history remains |

## Test commands

```bash
cd frontend && npm ci --no-audit --no-fund && npm run build
cd ../backend && npm ci --no-audit --no-fund && npm run check && npm test
cd .. && find scripts platform -name '*.sh' -print0 | xargs -0 -n1 bash -n
terraform fmt -check -recursive
terraform -chdir=terraform init -backend=false && terraform -chdir=terraform validate
terraform -chdir=platform init -backend=false && terraform -chdir=platform validate
ansible-playbook --syntax-check -i 'localhost,' -c local ansible/playbook.yml
docker build --pull -t autodeployers/platform:ci .
```

GitHub Actions runs the frontend/backend checks, Terraform and Ansible validation, a full `DRY_RUN=1` pipeline execution and a Docker image build on pushes and pull requests. Jenkins is not used.

The AWS end-to-end tests require a real AWS account, valid restricted CIDRs, credentials, an EC2 key pair and Docker Hub credentials. They must be run deliberately because they create billable cloud resources.
