# CI/CD Tooling Decision – Jenkins Removed

## Decision

The team has removed Jenkins from the implementation. GitHub Actions is used for continuous integration, while the dashboard backend runs the deployment scripts directly for continuous delivery.

## Why this design

- The source repository is already hosted on GitHub, so Actions integrates directly with pushes and pull requests.
- The CI workflow validates the frontend, backend, shell scripts, Terraform, Ansible and the full deployment sequence in dry-run mode.
- The deployment API needs persistent Terraform state, kubeconfig and workspace data. Running CD on the configured control-plane host avoids losing local state on a temporary GitHub-hosted runner.
- The project no longer needs a separately maintained Jenkins server, plugins, agents or Jenkins credentials.

## Updated responsibility split

| Activity | Tool | Trigger |
|---|---|---|
| Build and validate frontend | GitHub Actions | Push / pull request |
| Backend syntax and unit tests | GitHub Actions | Push / pull request |
| Terraform / Ansible / shell validation | GitHub Actions | Push / pull request |
| Safe end-to-end pipeline simulation | GitHub Actions | Push / pull request |
| Real infrastructure provisioning | Backend pipeline + Terraform | Admin deployment request |
| Server configuration | Backend pipeline + Ansible | Admin deployment request |
| Image build and publish | Backend pipeline + Docker | Admin deployment request |
| Kubernetes rollout | Backend pipeline + kubectl | Admin deployment request |

## Proposal alignment

The initial project proposal listed Jenkins as part of the DevOps stack. This implementation decision replaces that item with GitHub Actions for CI and backend-controlled scripts for CD. The team should disclose this tooling change to the instructor and update the final presentation and infographic. Do not state that the instructor approved the change unless approval has actually been received.
