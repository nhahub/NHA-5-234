# Project Plan – AutoDeployers

This plan groups work into deliverable-based phases. Dates should be aligned with the team's official DEPI schedule; no extra deadlines are assumed here.

| Phase | Activities | Main deliverables | Exit criteria |
|---|---|---|---|
| 1. Planning | Confirm problem, objectives, scope, team and risks | Approved Proposal, project plan, roles, risk register | Instructor/team agree on scope |
| 2. Requirements | Identify actors, use cases and functional/non-functional requirements | Requirements specification and acceptance criteria | Requirements reviewed by team |
| 3. Analysis & Design | Define architecture, data model, API, deployment flow and UI | Architecture, ERD, use case, sequence and DFD diagrams; wireframes | Design matches the implemented system |
| 4. Implementation | Improve dashboard/API; secure auth; implement Terraform, Ansible, Docker and Kubernetes pipeline | Source code, Dockerfile, Compose, scripts, IaC and GitHub Actions CI workflow | Simulation and real test path are repeatable |
| 5. Testing & QA | Unit tests, API tests, shell/Terraform/Ansible validation and AWS end-to-end test | Test plan, test evidence, bug log | Critical test cases pass; cloud resources cleaned up |
| 6. Finalization | Complete docs, infographic, slides and live demo rehearsal | User manual, technical docs, infographic, presentation and demo | Team can explain each component and each member's work |

## Risks and mitigation

| Risk | Impact | Mitigation |
|---|---|---|
| AWS resource costs | Unexpected charges | Restricted scope, budget alert, inspect resources and destroy after tests |
| Incorrect network rules | Exposed SSH/Kubernetes API | Require a trusted admin CIDR; keep dashboard ingress restricted |
| Docker registry authentication failure | Pods cannot pull images | Use a dedicated token and a Kubernetes image-pull secret |
| App image requires root | Pod fails non-root security policy | Document UID/GID 10001 requirement and validate the sample app |
| Kubernetes resource shortage | Rollout stalls | Keep resource requests/limits conservative and use a small test app |
| Tool integration failure | Pipeline stops before deployment | Keep separate stages, bounded timeouts, logs and manual stage tests |
| Secrets included in shared files | Credential compromise | `.env`/key ignores, redaction and immediate rotation of exposed credentials |

## Success indicators (KPIs)

- Deployment request reaches a final `deployed` or `failed` state with a recorded stage and logs.
- A valid sample application becomes reachable through its assigned NodePort.
- Viewer role cannot create deployments or apply scaling operations.
- No secret values appear in the dashboard logs or Git repository.
- AWS worker resources can be destroyed and verified after testing.
- GitHub Actions CI validation passes for frontend build, backend tests, shell syntax, Terraform, Ansible and pipeline dry-run.
