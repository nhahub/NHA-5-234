# AutoDeployers – Intelligent Infrastructure Automation Platform

AutoDeployers is a web-based deployment portal that coordinates the main DevOps workflow: request an application deployment, provision an AWS worker with Terraform, configure Kubernetes with Ansible, build and publish a Docker image, and deploy it to Kubernetes. Deployment stages, status and logs are available in the dashboard.

The core value of the project is **DevOps workflow automation**. The optional Gemini assistant is not required for provisioning, image build or Kubernetes deployment.

## Architecture at a glance

```text
Developer / Admin
       |
       v
React + Vite Dashboard
       |
       v
Node.js + Express API ---- SQLite (users, deployments, logs, actions)
       |
       +---- Backend-controlled deployment scripts
                    |
                    +---- Terraform ---- AWS EC2 worker
                    |
                    +---- Ansible ------ K3s installation + kubeconfig
                    |
                    +---- Docker ------- Docker Hub image
                    |
                    +---- kubectl ------ Kubernetes Deployment + NodePort Service
```

See [`docs/architecture.md`](docs/architecture.md) for the component responsibilities and boundaries.

## Project infographic

Official DEPI track: **Software Development - DevOps Engineer**.

![AutoDeployers project infographic](docs/infographic.png)

## Repository layout

| Path | Purpose |
|---|---|
| `frontend/` | React dashboard built with Vite |
| `backend/` | Express API, authentication, SQLite and pipeline orchestration |
| `scripts/` | Provision, configure, build, deploy and destroy stages |
| `terraform/` | AWS worker EC2 instance, key pair and security group |
| `ansible/` | K3s installation and kubeconfig retrieval |
| `k8s/` | Kubernetes Deployment and NodePort Service template |
| `.github/workflows/ci.yml` | GitHub Actions CI validation workflow |
| `platform/` | Optional hosted control-plane EC2 deployment |
| `sample-app/` | Small non-root container used for end-to-end validation |
| `docs/` | Architecture, security and testing documentation |

## Requirements

### Local development / simulation

- Node.js 22 or newer
- npm
- Git

### Real deployments

- Docker Engine / Docker Desktop with a working Docker daemon
- Terraform CLI
- Ansible and OpenSSH client
- `kubectl` and either MicroK8s or an AWS worker running K3s
- AWS credentials with least-privilege EC2 permissions (AWS target)
- Docker Hub account and an access token

For Docker Compose deployment, the platform image includes Terraform, Ansible, kubectl, Git, OpenSSH and the Docker CLI. The host Docker socket is mounted into the container so the pipeline can build images.

## 1. Run in simulation mode

Simulation does not create AWS resources and does not require Docker, Terraform, Ansible or Kubernetes.

```bash
cp backend/.env.example backend/.env
```

Keep these values in `backend/.env` for simulation:

```env
DRY_RUN=1
TARGET=microk8s
```

Start the API:

```bash
cd backend
npm ci --no-audit --no-fund
npm start
```

In a second terminal, start the dashboard:

```bash
cd frontend
npm ci --no-audit --no-fund
npm run dev
```

Open `http://localhost:5173`. Local demo accounts from `.env.example` are `admin / admin123` and `viewer / viewer123`. They are for local simulation only; never use them for a shared or public deployment.

## 2. Run the containerized control plane

The Docker Compose deployment packages the API, dashboard and DevOps toolchain into one service. The dashboard is served by Express on port 4000.

1. Create the environment file:

   ```bash
   cp backend/.env.example backend/.env
   ```

2. For a safe UI/API demonstration, keep `DRY_RUN=1`. For a real AWS deployment, set the following in `backend/.env`:

   ```env
   PUBLIC=1
   DRY_RUN=0
   TARGET=aws
   ADMIN_CIDR=YOUR_PUBLIC_IP/32
   APP_INGRESS_CIDR=0.0.0.0/0
   DOCKER_USER=your-dockerhub-user
   DOCKER_TOKEN=your-dockerhub-access-token
   AWS_DEFAULT_REGION=us-east-1
   AWS_ACCESS_KEY_ID=...
   AWS_SECRET_ACCESS_KEY=...
   SSH_KEY_PATH=/run/secrets/autodeployers.pem
   ```

   Use unique admin/viewer passwords of at least 12 characters and a random `AUTH_SECRET` of at least 32 characters. If the SQLite database was previously initialized with demo passwords, reset that database before enabling `PUBLIC=1` (back up first; deleting it removes local user/deployment history). Do not put real secrets in Git.

3. Place the EC2 private key at `secrets/autodeployers.pem` and restrict its permissions (`chmod 600` from WSL/Linux). The corresponding EC2 key pair must exist in the selected AWS region.

4. On Linux/WSL, determine the Docker socket group ID and start the service:

   ```bash
   export DOCKER_GID="$(stat -c '%g' /var/run/docker.sock)"
   docker compose up --build -d
   docker compose logs -f platform
   ```

5. Open `http://localhost:4000`. The health endpoint is `http://localhost:4000/api/health`.

Useful commands:

```bash
docker compose ps
docker compose logs -f platform
docker compose down                 # keeps deployment data
docker compose down -v              # deletes the named data volume; destructive
```

**Docker socket warning:** mounting `/var/run/docker.sock` gives the platform container powerful control over the host Docker daemon and can effectively grant host-level privileges. Run this only on a trusted machine and do not expose the admin account to untrusted users.

## 3. Real AWS deployment workflow

When an admin submits a deployment, the local pipeline runs these stages in order:

1. **Provision:** Terraform creates one EC2 worker. SSH and Kubernetes API access are restricted to `ADMIN_CIDR`.
2. **Configure:** Ansible installs K3s, waits for the node to become Ready and retrieves a kubeconfig. SSH host keys are pinned in the workspace using trust-on-first-use.
3. **Build:** the platform clones the selected public GitHub/GitLab repository, requires a root-level Dockerfile, builds an image tagged with the source commit and pushes it to Docker Hub.
4. **Deploy:** the platform creates/updates the Docker Hub image-pull secret, renders the Kubernetes manifest, validates it server-side, applies the Deployment and NodePort Service, and waits for rollout completion.
5. **Observe:** status, the returned application URL and pipeline logs appear in the dashboard.

The worker instance is reused between deployments in the same workspace. The NodePort range is 30100–30199. The current MVP supports `dev`, `staging` and `prod` namespaces and 1–5 replicas.

### Network rules

- `ADMIN_CIDR` is required for AWS. When the pipeline runs locally or in Docker Compose, use the controller machine public IPv4 address with `/32`. When the hosted control plane runs the pipeline, use the control-plane server public egress IP with `/32`. Do not use `0.0.0.0/0` for SSH or the Kubernetes API.
- `APP_INGRESS_CIDR` controls access to NodePort applications. Its default is `0.0.0.0/0` for public demo apps; restrict it for private demonstrations.
- The hosted dashboard uses HTTP in this version. The `platform/` Terraform module requires a restricted `dashboard_cidr`; configure HTTPS before making the dashboard broadly public.

### Cleanup

Run the destroy script from the same runtime/workspace that provisioned the worker. For Docker Compose:

```bash
docker compose exec platform bash /app/scripts/destroy.sh
```

This destroys the AWS worker managed by the Terraform state in the named volume. It does not delete the SQLite deployment history. Verify the AWS console for leftover instances, volumes and addresses after cleanup. AWS usage may incur charges; do not assume that every resource is free-tier eligible.

## 4. Optional hosted control plane on AWS

The `platform/` Terraform module creates a separate control-plane EC2 instance that hosts the dashboard/API. It is optional; the simpler Docker Compose setup is usually easier for a project demonstration. Use your own restricted public IPv4 CIDR for both SSH and dashboard access:

```bash
terraform -chdir=platform init
terraform -chdir=platform apply \
  -var="ssh_cidr=YOUR_PUBLIC_IP/32" \
  -var="dashboard_cidr=YOUR_PUBLIC_IP/32"
```

After cloud-init finishes, SSH to the instance and run `/opt/autodeployers/platform/setup-secrets.sh`. It prompts for strong dashboard passwords, Docker Hub credentials and AWS credentials. It detects the control server public IP as the default `ADMIN_CIDR` for worker SSH/Kubernetes API access; confirm that value or enter the correct controller egress IP/CIDR. The dashboard endpoint is HTTP and restricted to `dashboard_cidr`; do not open it broadly without adding HTTPS. To remove the control plane, run `terraform -chdir=platform destroy` with the same CIDR variables. AWS resources may incur charges.

## 5. GitHub Actions CI and deployment execution

Jenkins has been removed completely. No Jenkins server, Jenkinsfile, Jenkins credentials or Jenkins runtime configuration is required.

GitHub Actions runs continuous-integration checks on pushes and pull requests using `.github/workflows/ci.yml`. The workflow validates the frontend production build, backend syntax and tests, shell scripts, Terraform modules, Ansible playbook, a safe dry-run of all four deployment stages and the platform Docker image build. It does not need AWS credentials and does not create cloud resources.

For continuous delivery, the authenticated dashboard API executes the same `scripts/provision.sh`, `scripts/configure.sh`, `scripts/build.sh` and `scripts/deploy.sh` stages on the configured control-plane host. This is intentional: Terraform state, kubeconfig and deployment workspace remain on a persistent host instead of being lost on an ephemeral GitHub-hosted runner. Configure the control-plane host with the required AWS, SSH and Docker Hub credentials as described above.

## 6. Run tests and validations

```bash
cd frontend && npm ci --no-audit --no-fund && npm run build
cd ../backend && npm ci --no-audit --no-fund && npm run check && npm test
cd .. && find scripts platform -name '*.sh' -print0 | xargs -0 -n1 bash -n
terraform fmt -check -recursive
terraform -chdir=terraform init -backend=false && terraform -chdir=terraform validate
terraform -chdir=platform init -backend=false && terraform -chdir=platform validate
ansible-playbook --syntax-check -i 'localhost,' -c local ansible/playbook.yml
```

GitHub Actions runs the non-cloud validation checks and the complete pipeline dry-run on pushes and pull requests. AWS deployment tests must be performed separately from the persistent control plane with real credentials and explicit cost controls.

## Security and operational notes

- `backend/.env`, private keys, AWS credentials, Terraform state, kubeconfig and database files are ignored by Git.
- `PUBLIC=1` makes startup fail when public passwords or the authentication secret are weak.
- The API uses salted scrypt password hashes, expiring HMAC tokens, admin/viewer role checks, login throttling and security headers.
- User workload containers must support non-root UID/GID 10001 and listen on the configured application port.
- Kubernetes pods drop all Linux capabilities, disallow privilege escalation, use the RuntimeDefault seccomp profile and do not mount a service-account token.
- Use dedicated credentials with least privilege and rotate any secret that has been included in a shared archive.

See [`docs/security.md`](docs/security.md) and [`docs/testing.md`](docs/testing.md) for checklists and test cases.

## Current scope

Implemented core workflow: React dashboard, Express API, SQLite history, role-based access, Terraform AWS provisioning, Ansible K3s setup, Docker build/push, Kubernetes Deployment/Service, status/log tracking and GitHub Actions CI validation. Jenkins is not part of this version.

Optional AI capabilities: Gemini-based failure explanation and replica-scaling suggestions. They are not prerequisites for the deployment pipeline.

Future work: multi-cloud provisioning, managed Kubernetes, advanced monitoring/observability, a message queue, microservices decomposition, mobile dashboard and natural-language deployment requests.
