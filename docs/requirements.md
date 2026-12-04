# Requirements Specification – AutoDeployers

## Problem statement

Provisioning cloud infrastructure and deploying applications involves coordinating tools such as Terraform, Ansible, Docker, Kubernetes and CI automation. Manual coordination requires specialist knowledge, takes time and increases the chance of configuration and deployment errors.

## Project objective

Provide a web-based deployment portal that guides an authorized user through application deployment using a single dashboard and an automated DevOps pipeline.

## Stakeholders and users

| Actor | Need |
|---|---|
| Developer | Submit an application repository and deployment settings; see the deployment result |
| DevOps engineer | Reduce repeated manual infrastructure and deployment steps; inspect pipeline logs |
| Administrator | Manage deployment requests and privileged operations |
| Viewer | Read deployment history, status and logs without starting deployments |
| Project team / instructor | Review the implementation, evidence and documentation |

## Functional requirements

| ID | Requirement | Current implementation |
|---|---|---|
| FR-01 | The system shall authenticate dashboard users. | Implemented |
| FR-02 | The system shall distinguish admin and viewer roles. | Implemented |
| FR-03 | An admin shall submit a repository URL, project name, environment, replica count and application port. | Implemented |
| FR-04 | The system shall validate project names, supported Git hosts, environment, replicas and ports before deployment. | Implemented |
| FR-05 | The system shall provision the AWS worker infrastructure using Terraform when AWS is selected. | Implemented; requires AWS credentials and a restricted administrator CIDR |
| FR-06 | The system shall configure the worker Kubernetes environment using Ansible. | Implemented for the AWS/K3s path |
| FR-07 | The system shall build and publish the application container image. | Implemented; requires a Dockerfile at repository root and Docker Hub credentials |
| FR-08 | The system shall deploy the image to Kubernetes using a Deployment and NodePort Service. | Implemented |
| FR-09 | The system shall display deployment stages, status, application URL and logs. | Implemented |
| FR-10 | A viewer shall be able to inspect deployments but shall not create deployments or apply privileged actions. | Implemented |
| FR-11 | The system shall retain deployment history and scaling action history in SQLite. | Implemented |
| FR-12 | The system shall validate code and infrastructure changes through GitHub Actions on pushes and pull requests. | Implemented in `.github/workflows/ci.yml` |
| FR-13 | The backend shall execute deployment stages through the provision, configure, build and deploy scripts after an authorized admin request. | Implemented; requires a persistent control-plane host and deployment credentials |
| FR-14 | The system may provide AI-generated failure explanations and replica-scaling suggestions. | Optional; not required by the core deployment flow |

## Non-functional requirements and acceptance criteria

| Area | Acceptance criterion | Evidence / status |
|---|---|---|
| Security | Passwords are hashed; admin actions are role-protected; secrets are not committed. | Implemented controls; operator configuration still required |
| Network security | SSH and Kubernetes API are limited to a trusted admin CIDR. | Terraform requires `ADMIN_CIDR` |
| Workload security | Deployed pods run as non-root, drop capabilities and disable privilege escalation. | Kubernetes manifest enforces UID/GID 10001 |
| Reliability | The dashboard reports pipeline failures and keeps bounded logs. | Implemented; end-to-end failure tests required |
| Usability | The dashboard is responsive and keyboard-operable. | Responsive CSS and keyboard-accessible history action; manual accessibility review required |
| Maintainability | Pipeline stages are separated into scripts and validated in CI. | Implemented; CI workflow added |
| Portability | The API/dashboard can be run locally or in Docker Compose. | Implemented; AWS pipeline inside Compose requires host Docker socket and credentials |
| Observability | Users can inspect stage status and deployment logs. | Implemented; advanced metrics/monitoring remains future work |

## Constraints

- Current cloud provisioning targets AWS EC2.
- Kubernetes target options are MicroK8s locally or K3s on an AWS worker.
- Source repositories must be public HTTPS GitHub or GitLab repositories with a root-level Dockerfile.
- Application images must support UID/GID 10001 and expose the configured port.
- The current MVP supports `dev`, `staging` and `prod` environments, 1–5 replicas and NodePorts 30100–30199.
- AWS account limits and costs must be checked before real deployment.
