# System Design Diagrams – AutoDeployers

## Use case diagram

```mermaid
flowchart LR
  Admin[Admin] --> Login((Sign in))
  Viewer[Viewer] --> Login
  Admin --> Submit((Submit deployment))
  Admin --> Apply((Apply scaling action))
  Admin --> History((View history and logs))
  Viewer --> History
  Submit --> Pipeline((Run deployment pipeline))
  Pipeline --> Provision((Provision infrastructure))
  Pipeline --> Configure((Configure Kubernetes))
  Pipeline --> Build((Build and push image))
  Pipeline --> Deploy((Deploy application))
```

## Deployment sequence

```mermaid
sequenceDiagram
  actor Admin
  participant UI as React Dashboard
  participant API as Express API
  participant DB as SQLite
  participant Runner as Pipeline Runner
  participant TF as Terraform / AWS
  participant Ansible
  participant Docker as Docker Hub
  participant K8s as Kubernetes

  Admin->>UI: Submit repository and deployment settings
  UI->>API: POST /api/deployments
  API->>API: Authenticate admin and validate request
  API->>DB: Store queued deployment
  API-->>UI: Return deployment record
  API->>Runner: Queue deployment
  Runner->>TF: Provision worker EC2
  Runner->>Ansible: Install K3s and fetch kubeconfig
  Runner->>Docker: Build and push commit-tagged image
  Runner->>K8s: Apply image pull secret, Deployment and Service
  K8s-->>Runner: Rollout status
  Runner->>DB: Store status, URL and logs
  UI->>API: Poll deployment status
  API->>DB: Read status and logs
  API-->>UI: Return updated deployment
```

## Data model (ERD)

```mermaid
erDiagram
  USERS {
    int id PK
    string username UK
    string password_hash
    string role
    datetime created_at
  }
  DEPLOYMENTS {
    int id PK
    string name
    string repo_url
    string environment
    int replicas
    int app_port
    int node_port
    string status
    string stage
    string app_url
    text logs
    string template
    datetime created_at
    datetime finished_at
  }
  ACTIONS {
    int id PK
    int deployment_id FK
    string type
    string detail
    datetime created_at
  }
  DEPLOYMENTS ||--o{ ACTIONS : records
```

The current database has three tables: `users`, `deployments` and `actions`. The `actions` table records operations associated with a deployment. Existing SQLite databases are upgraded additively when the `template` column is missing.

## Deployment data flow

```mermaid
flowchart TD
  A[Admin enters repository and settings] --> B[Express validates request]
  B -->|Invalid| C[Return validation error]
  B -->|Valid| D[Store deployment in SQLite]
  D --> E[Queue pipeline]
  E --> F[Terraform provisions EC2]
  F --> G[Ansible installs K3s]
  G --> H[Docker builds and pushes image]
  H --> I[Kubernetes pulls image and rolls out Deployment]
  I --> J[Save status, URL and logs]
  J --> K[Dashboard shows deployment result]
  I -->|Failure| L[Mark deployment failed and retain logs]
```

## Deployment states

`queued` → `provisioning` → `configuring` → `building` → `deploying` → `deployed`

Any failed pipeline stage moves the deployment to `failed`. If the API restarts while a deployment is active, the updated API marks that record as interrupted/failed rather than leaving it active indefinitely.
