# AutoDeployers – System Architecture

## Purpose

AutoDeployers provides a web dashboard that coordinates application deployment. The current implementation is a React/Vite dashboard, a Node.js/Express control API, SQLite persistence, and a backend-controlled shell pipeline. GitHub Actions provides continuous integration checks for code, infrastructure definitions and the pipeline's safe simulation path. No Jenkins server or Jenkins integration is used.

## Implemented deployment flow

```mermaid
flowchart LR
    DEV[Developer] -->|Push / Pull Request| GHA[GitHub Actions CI]
    GHA --> TESTS[Build, Tests, IaC Validation]
    USER[Developer / Admin] --> UI[React Dashboard]
    UI --> API[Node.js / Express API]
    API --> AUTH[RBAC + Token Authentication]
    API --> DB[(SQLite Deployment History)]
    API --> PIPE[Backend Pipeline Scripts]
    PIPE --> TF[Terraform]
    TF --> EC2[AWS EC2 Worker]
    PIPE --> AN[Ansible]
    AN --> K3S[K3s Kubernetes]
    PIPE --> DOCKER[Docker Build / Push]
    DOCKER --> HUB[(Docker Hub Registry)]
    HUB --> K3S
    PIPE --> K8S[Kubernetes Deployment + NodePort Service]
    K3S --> K8S
    K8S --> APP[Deployed Application]
    API --> UI
```

## Components

| Component | Responsibility | Implementation status |
|---|---|---|
| React + Vite | Login, deployment form, progress, logs and history | Implemented |
| Node.js + Express | REST API, authentication, validation and deployment orchestration | Implemented |
| SQLite | Users, deployments, logs and action history | Implemented |
| GitHub Actions | CI checks on pushes and pull requests: frontend build, backend tests, shell, Terraform and Ansible validation, pipeline dry-run | Implemented in `.github/workflows/ci.yml` |
| Terraform | Creates the AWS worker EC2 instance and restricted security group | Implemented for AWS target |
| Ansible | Installs K3s and retrieves kubeconfig | Implemented for AWS target |
| Docker | Builds and pushes user application images | Implemented |
| Docker Hub | Container image registry | Implemented |
| Kubernetes / K3s / MicroK8s | Runs the deployed application with a NodePort service | Implemented |
| Gemini | Optional deployment-failure explanation and scaling advice | Optional; not required for the core DevOps workflow |

## Deployment targets

- **MicroK8s:** local development target when the backend and pipeline scripts run on a Linux/WSL host with MicroK8s installed.
- **AWS:** Terraform provisions one worker EC2 instance; Ansible installs K3s; the deployment scripts build and publish the image and apply Kubernetes resources.
- **Hosted control plane:** `platform/` provisions a separate control-plane EC2 instance that hosts the dashboard/API and runs the same AWS worker provisioning flow.
- **Docker Compose:** packages the control API, dashboard and deployment toolchain. The Docker socket is mounted so the container can invoke the host Docker daemon. This grants the platform container powerful control over the Docker host and must only be used by trusted administrators.

## CI and deployment responsibilities

- **GitHub Actions (CI):** validates source changes on pushes and pull requests. It does not hold cloud credentials and does not provision AWS resources.
- **Dashboard/API (CD):** executes the deployment scripts on the configured control-plane host after an authorized admin submits a deployment. This keeps Terraform state and kubeconfig in the persistent deployment workspace rather than an ephemeral CI runner.
- **Jenkins:** removed from the project. No Jenkins service, credentials, pipeline file or runtime integration is required.

## Security boundaries

- Dashboard users are authenticated as `admin` or `viewer`.
- Only admins can create deployments or apply scaling actions.
- AWS SSH and Kubernetes API ingress must be restricted to `ADMIN_CIDR`.
- Application NodePorts are controlled separately by `APP_INGRESS_CIDR`.
- Docker Hub credentials are used to push images and create a Kubernetes image-pull secret.
- Kubernetes pods run as non-root UID/GID 10001, drop Linux capabilities, disable privilege escalation and do not mount a service-account token.

## Explicitly out of scope for the current implementation

Multi-cloud provisioning, managed EKS, a message queue, microservices decomposition, advanced observability, mobile clients and natural-language deployment requests remain future enhancements. The AI advisor is optional and is not part of the critical deployment path.
